import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, signal } from '@angular/core';
import { Observable, concat, defer, last, map, of, tap } from 'rxjs';

import { Icon } from '../../../shared/icon/icon';
import { RichTextEditor } from '../../../shared/rich-text-editor/rich-text-editor';
import { LegalService } from '../../../services/legal.service';
import { SiteSettingsService } from '../../../services/site-settings.service';
import {
  LegalCode, LegalComplements, LegalDocument, LegalHighlight, LegalIcon, LegalPageUpdate, RetentionKey,
} from '../../../models/legal.model';
import { LEGAL_DRAFTS } from '../../../legal/legal-drafts';
import { RETENTION_LABEL } from '../../../legal/data-inventory';
import { LEGAL_TOKENS, LegalValues, missingTokens } from '../../../legal/legal-render';
import { articleText, sanitizeArticle } from '../../../news/news-rich-text';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { SettingsSection } from '../settings-section/settings-section';
import { SETTINGS_TAB, SettingsTab } from '../settings-tab';

const CODES: LegalCode[] = ['confidentialite', 'mentions-legales'];
const RETENTIONS: RetentionKey[] = ['comptes', 'membres', 'journal'];
const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tunis' });

const ICONS: { value: LegalIcon; label: string }[] = [
  { value: 'ban', label: 'Interdiction' }, { value: 'check', label: 'Validation' }, { value: 'eyeOff', label: 'Œil barré' },
  { value: 'trash', label: 'Corbeille' }, { value: 'shield', label: 'Bouclier' }, { value: 'lock', label: 'Cadenas' },
  { value: 'user', label: 'Personne' }, { value: 'building', label: 'Bâtiment' }, { value: 'file', label: 'Document' },
  { value: 'globe', label: 'Globe' }, { value: 'mail', label: 'Courriel' }, { value: 'info', label: 'Information' },
];

const TOKEN_LABEL: Record<keyof LegalValues, string> = {
  laboratoire: 'nom du laboratoire', email: 'e-mail', adresse: 'adresse', directeur: 'directeur',
  hebergeur: 'hébergeur', 'declaration-inpdp': 'déclaration INPDP',
};

const toUpdate = (p: LegalDocument): LegalPageUpdate =>
  ({ introduction: p.introduction, enBref: p.enBref.map(h => ({ ...h })), contenu: p.contenu, statut: p.statut, resume: '' });

/**
 * Onglet « Pages légales » des paramètres : contenu, points « En bref », statut (Brouillon / Validé et
 * publié) et résumé de version de chaque page ; champs communs à compléter (hébergeur, déclaration
 * INPDP, durées de conservation). Une page non validée n'est jamais affichée sur le site.
 */
@Component({
  selector: 'app-legal-pages-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RichTextEditor, StatusPill, SettingsSection],
  templateUrl: './legal-pages-admin.html',
  styleUrl: './legal-pages-admin.css',
  providers: [{ provide: SETTINGS_TAB, useExisting: forwardRef(() => LegalPagesAdmin) }],
})
export class LegalPagesAdmin implements SettingsTab {
  private readonly service = inject(LegalService);
  protected readonly site = inject(SiteSettingsService);

  protected readonly codes = CODES;
  protected readonly retentions = RETENTIONS;
  protected readonly retentionLabel = RETENTION_LABEL;
  protected readonly icons = ICONS;
  protected readonly tokens = LEGAL_TOKENS.map(t => ({ token: `[[${t}]]`, label: TOKEN_LABEL[t] }));

  protected readonly current = signal<LegalCode>('confidentialite');
  protected readonly loadError = signal(false);
  private readonly saved = signal<Partial<Record<LegalCode, LegalDocument>>>({});
  protected readonly drafts = signal<Partial<Record<LegalCode, LegalPageUpdate>>>({});
  private readonly savedComplements = signal<LegalComplements | null>(null);
  protected readonly complements = signal<LegalComplements | null>(null);

  protected readonly page = computed(() => this.saved()[this.current()] ?? null);
  protected readonly draft = computed(() => this.drafts()[this.current()] ?? null);
  protected readonly loaded = computed(() => CODES.every(c => !!this.saved()[c]) && !!this.complements());
  protected readonly isStarter = computed(() => {
    const d = this.draft();
    return !!d && (d.statut === 'BROUILLON' || d.contenu.trim() === LEGAL_DRAFTS[this.current()].contenu.trim());
  });
  protected readonly lastUpdate = computed(() => {
    const iso = this.page()?.dateMiseAJour;
    return iso ? DATE.format(new Date(iso)) : null;
  });
  protected readonly missing = computed(() => {
    const d = this.draft();
    const c = this.complements();
    if (!d || !c) return [];
    const values: LegalValues = {
      laboratoire: this.site.identity().nom, email: this.site.contact().email, adresse: this.site.address() || null,
      directeur: 'ok', hebergeur: c.hebergeur, 'declaration-inpdp': c.declarationInpdp,
    };
    return missingTokens([d.contenu, ...d.enBref.map(h => h.texte)], values).map(t => TOKEN_LABEL[t]);
  });

  private readonly changedCodes = computed(() =>
    CODES.filter(c => {
      const s = this.saved()[c];
      const d = this.drafts()[c];
      const norm = (u: LegalPageUpdate) => JSON.stringify({ ...u, contenu: sanitizeArticle(u.contenu), resume: '' });
      return !!s && !!d && norm(toUpdate(s)) !== norm(d);
    }));
  private readonly complementsChanged = computed(() =>
    JSON.stringify(this.complements()) !== JSON.stringify(this.savedComplements()));

  /** Erreurs par page ; la publication exige un contenu et un résumé du changement. */
  protected readonly errors = computed(() => {
    const out: Partial<Record<LegalCode, { contenu?: string; resume?: string }>> = {};
    for (const c of this.changedCodes()) {
      const d = this.drafts()[c]!;
      if (d.statut !== 'PUBLIEE') continue;
      const e: { contenu?: string; resume?: string } = {};
      if (!articleText(d.contenu)) e.contenu = 'Le contenu est vide : impossible de publier la page.';
      if (!d.resume.trim()) e.resume = 'Résumez le changement : il apparaît dans l’historique des versions.';
      if (Object.keys(e).length) out[c] = e;
    }
    return out;
  });
  protected readonly currentErrors = computed(() => this.errors()[this.current()] ?? {});

  readonly valid = computed(() => Object.keys(this.errors()).length === 0);
  readonly dirty = computed(() => this.changedCodes().length > 0 || this.complementsChanged());

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loadError.set(false);
    for (const code of CODES) {
      this.service.adminGet(code).subscribe({
        next: b => {
          this.saved.update(s => ({ ...s, [code]: b.page }));
          this.drafts.update(d => ({ ...d, [code]: toUpdate(b.page) }));
          if (!this.savedComplements()) {
            this.savedComplements.set(structuredClone(b.complements));
            this.complements.set(structuredClone(b.complements));
          }
        },
        error: () => this.loadError.set(true),
      });
    }
  }

  protected statusOf(code: LegalCode): string {
    return this.saved()[code]?.statut ?? 'BROUILLON';
  }

  protected patch(change: Partial<LegalPageUpdate>): void {
    const code = this.current();
    this.drafts.update(d => ({ ...d, [code]: { ...d[code]!, ...change } }));
  }

  protected patchHighlight(i: number, change: Partial<LegalHighlight>): void {
    const d = this.draft();
    if (d) this.patch({ enBref: d.enBref.map((h, j) => (j === i ? { ...h, ...change } : h)) });
  }

  protected addHighlight(): void {
    const d = this.draft();
    if (d && d.enBref.length < 4) this.patch({ enBref: [...d.enBref, { icone: 'info', texte: '' }] });
  }

  protected removeHighlight(i: number): void {
    const d = this.draft();
    if (d) this.patch({ enBref: d.enBref.filter((_, j) => j !== i) });
  }

  protected useStarter(): void {
    const s = LEGAL_DRAFTS[this.current()];
    this.patch({ introduction: s.introduction, enBref: s.enBref.map(h => ({ ...h })), contenu: s.contenu, statut: 'BROUILLON' });
  }

  protected patchComplements(change: Partial<LegalComplements>): void {
    this.complements.update(c => (c ? { ...c, ...change } : c));
  }

  protected setRetention(key: RetentionKey, value: string): void {
    this.complements.update(c => (c ? { ...c, durees: { ...c.durees, [key]: value.trim() || null } } : c));
  }

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  save(): Observable<void> {
    if (!this.valid()) return of(undefined);
    const steps: Observable<unknown>[] = this.changedCodes().map(code => defer(() => {
      const d = this.drafts()[code]!;
      return this.service.save(code, { ...d, resume: d.resume.trim() }).pipe(tap(page => {
        this.saved.update(s => ({ ...s, [code]: page }));
        this.drafts.update(x => ({ ...x, [code]: toUpdate(page) }));
      }));
    }));
    if (this.complementsChanged() && this.complements()) {
      steps.push(defer(() => this.service.saveComplements(this.complements()!).pipe(tap(c => {
        this.savedComplements.set(structuredClone(c));
        this.complements.set(structuredClone(c));
      }))));
    }
    if (!steps.length) return of(undefined);
    return concat(...steps).pipe(last(), map(() => undefined));
  }

  reset(): void {
    const s = this.saved();
    this.drafts.set(Object.fromEntries(CODES.filter(c => s[c]).map(c => [c, toUpdate(s[c]!)])));
    this.complements.set(structuredClone(this.savedComplements()));
  }
}
