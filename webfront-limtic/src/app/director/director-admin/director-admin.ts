import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, computed, effect, forwardRef, inject, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, tap, throwError } from 'rxjs';

import { SettingsSection } from '../../admin/settings/settings-section/settings-section';
import { SETTINGS_TAB, SettingsTab } from '../../admin/settings/settings-tab';
import { Icon } from '../../shared/icon/icon';
import { CareerEntry, LabDirector, LabDirectorUpdate } from '../../models/director.model';
import { DirectorService } from '../../services/director.service';
import { ResearcherService } from '../../services/researcher.service';
import { sanitizeRichText } from '../rich-text';

type CareerDraft = Omit<CareerEntry, 'id'> & { key: number; current: boolean };
type Command = 'bold' | 'italic' | 'insertUnorderedList' | 'insertOrderedList' | 'createLink' | 'removeFormat';

const CITATION_MAX = 300;
const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Onglet « Direction » des paramètres (/admin/parametres/direction), réservé à l'administrateur
 * et au directeur (contrôle final côté back). GET / PUT /api/admin/laboratoire/directeur.
 */
@Component({
  selector: 'app-director-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSection, Icon],
  templateUrl: './director-admin.html',
  styleUrls: ['./director-settings.css', './director-settings-career.css'],
  providers: [{ provide: SETTINGS_TAB, useExisting: forwardRef(() => DirectorAdmin) }],
})
export class DirectorAdmin implements SettingsTab {
  private readonly service = inject(DirectorService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly editor = viewChild<ElementRef<HTMLDivElement>>('editor');

  protected readonly citationMax = CITATION_MAX;
  protected readonly toolbar: { cmd: Command; label: string; text: string }[] = [
    { cmd: 'bold', label: 'Gras', text: 'G' },
    { cmd: 'italic', label: 'Italique', text: 'I' },
    { cmd: 'insertUnorderedList', label: 'Liste à puces', text: '•' },
    { cmd: 'insertOrderedList', label: 'Liste numérotée', text: '1.' },
    { cmd: 'createLink', label: 'Insérer un lien', text: 'Lien' },
    { cmd: 'removeFormat', label: 'Effacer la mise en forme', text: 'Effacer' },
  ];

  // Tous les chercheurs du laboratoire, fiche validée ou non : le directeur peut être désigné avant la validation de sa fiche.
  protected readonly researchers = toSignal(inject(ResearcherService).listForMembers().pipe(catchError(() => of([]))), { initialValue: [] });
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  /** Aucun directeur désigné : le formulaire part vide et l'enregistrement désigne le chercheur choisi. */
  protected readonly noDirector = signal(false);
  /** Erreur d'image (format, taille), affichée sous les images. */
  protected readonly message = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // ── Formulaire ─────────────────────────────────────────────────────
  protected readonly slug = signal('');
  protected readonly fonction = signal('Directeur du laboratoire');
  protected readonly titreMot = signal('');
  protected readonly motHtml = signal('');
  protected readonly titreCitation = signal('Notre vision');
  protected readonly citation = signal('');
  protected readonly telephone = signal('');
  protected readonly career = signal<CareerDraft[]>([]);

  protected readonly signatureFile = signal<File | null>(null);
  protected readonly portraitFile = signal<File | null>(null);
  protected readonly signatureUrl = signal<string | null>(null);
  protected readonly portraitUrl = signal<string | null>(null);
  private readonly removeSignature = signal(false);
  private readonly removePortrait = signal(false);
  private nextKey = 1;
  private initialHtml = '';
  private loaded: LabDirector | null = null;
  /** État enregistré, comparé au formulaire pour savoir s'il a été modifié. */
  private readonly savedSnapshot = signal('');

  protected readonly citationLeft = computed(() => CITATION_MAX - this.citation().length);
  protected readonly errors = computed(() => {
    const list: string[] = [];
    if (!this.slug()) list.push('Choisissez le directeur parmi les chercheurs.');
    if (this.citation().length > CITATION_MAX) list.push(`La citation dépasse ${CITATION_MAX} caractères.`);
    this.career().forEach((c, i) => {
      if (!c.intitule.trim() || !c.etablissement.trim() || !c.dateDebut) {
        list.push(`Parcours, entrée ${i + 1} : intitulé, établissement et date de début sont obligatoires.`);
      } else if (!c.current && c.dateFin && c.dateFin < c.dateDebut) {
        list.push(`Parcours, entrée ${i + 1} : la date de fin précède la date de début.`);
      }
    });
    return list;
  });

  private readonly snapshot = computed(() => JSON.stringify({
    slug: this.slug(), fonction: this.fonction(), titreMot: this.titreMot(), motHtml: this.motHtml(),
    titreCitation: this.titreCitation(), citation: this.citation(), telephone: this.telephone(),
    career: this.career().map(({ key: _key, ...c }) => c),
    signature: this.signatureFile()?.name ?? null, portrait: this.portraitFile()?.name ?? null,
    removeSignature: this.removeSignature(), removePortrait: this.removePortrait(),
  }));

  readonly dirty = computed(() => !this.loading() && !this.loadError() && this.snapshot() !== this.savedSnapshot());
  readonly valid = computed(() => this.errors().length === 0);

  constructor() {
    this.service.getForAdmin().subscribe({
      next: d => { if (d) this.fill(d); else this.fillEmpty(); this.loading.set(false); },
      error: () => { this.loading.set(false); this.loadError.set(true); },
    });

    // L'éditeur reçoit le contenu initial une seule fois (sinon le curseur saute)
    effect(() => {
      const el = this.editor()?.nativeElement;
      if (el && this.isBrowser && !el.dataset['ready']) {
        el.innerHTML = this.initialHtml;
        el.dataset['ready'] = '1';
      }
    });

    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      for (const url of [this.signatureUrl(), this.portraitUrl()]) if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    });
  }

  // ── Éditeur de texte riche ─────────────────────────────────────────
  protected exec(cmd: Command): void {
    if (!this.isBrowser) return;
    this.editor()?.nativeElement.focus();
    if (cmd === 'createLink') {
      const url = prompt('Adresse du lien (https://…)');
      if (!url || !/^(https?:\/\/|mailto:)/i.test(url.trim())) return;
      document.execCommand('createLink', false, url.trim());
    } else {
      document.execCommand(cmd);
    }
    this.syncEditor();
  }

  protected syncEditor(): void {
    const el = this.editor()?.nativeElement;
    if (el) this.motHtml.set(sanitizeRichText(el.innerHTML));
  }

  /** Collage : texte brut uniquement, pour ne pas importer de styles externes. */
  protected onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') ?? '';
    document.execCommand('insertText', false, text);
  }

  // ── Images ────────────────────────────────────────────────────────
  protected pick(kind: 'signature' | 'portrait', input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const allowed = kind === 'signature' ? ['image/png', 'image/svg+xml'] : ['image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      this.message.set({ kind: 'error', text: kind === 'signature'
        ? 'La signature doit être un fichier PNG ou SVG à fond transparent.'
        : 'Le portrait détouré doit être un fichier PNG ou WebP à fond transparent.' });
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      this.message.set({ kind: 'error', text: 'Le fichier dépasse 2 Mo.' });
      return;
    }
    const url = URL.createObjectURL(file);
    this.message.set(null);
    if (kind === 'signature') { this.signatureFile.set(file); this.signatureUrl.set(url); this.removeSignature.set(false); }
    else { this.portraitFile.set(file); this.portraitUrl.set(url); this.removePortrait.set(false); }
  }

  protected clearImage(kind: 'signature' | 'portrait'): void {
    if (kind === 'signature') { this.signatureFile.set(null); this.signatureUrl.set(null); this.removeSignature.set(true); }
    else { this.portraitFile.set(null); this.portraitUrl.set(null); this.removePortrait.set(true); }
  }

  // ── Parcours ──────────────────────────────────────────────────────
  protected addEntry(): void {
    this.career.update(list => [...list, {
      key: this.nextKey++, intitule: '', etablissement: '', dateDebut: '', dateFin: null, current: false,
      description: null, chiffres: [],
    }]);
  }

  protected updateEntry(index: number, change: Partial<CareerDraft>): void {
    this.career.update(list => list.map((c, i) => (i === index ? { ...c, ...change } : c)));
  }

  protected move(index: number, step: -1 | 1): void {
    this.career.update(list => {
      const next = [...list];
      const target = index + step;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  protected removeEntry(index: number): void {
    this.career.update(list => list.filter((_, i) => i !== index));
  }

  // ── Enregistrement (bouton « Enregistrer » de la page des paramètres) ──
  save(): Observable<void> {
    this.syncEditor();
    if (this.errors().length) return throwError(() => new Error('invalid'));
    const update: LabDirectorUpdate = {
      chercheurSlug: this.slug(),
      fonction: this.fonction(),
      titreMot: this.titreMot().trim() || null,
      motHtml: this.motHtml() || null,
      titreCitation: this.titreCitation().trim() || null,
      citation: this.citation().trim() || null,
      telephone: this.telephone().trim() || null,
      supprimerSignature: this.removeSignature(),
      supprimerPortrait: this.removePortrait(),
      parcours: this.career().map(({ key: _key, current, ...c }) => ({
        ...c,
        intitule: c.intitule.trim(),
        etablissement: c.etablissement.trim(),
        description: c.description?.trim() || null,
        dateFin: current ? null : c.dateFin || null,
      })),
    };
    return this.service.save(update, this.signatureFile(), this.portraitFile()).pipe(
      tap(d => this.fill(d)),
      map(() => undefined),
    );
  }

  reset(): void {
    if (this.loaded) this.fill(this.loaded);
    else this.fillEmpty();
    const el = this.editor()?.nativeElement;
    if (el && this.isBrowser) el.innerHTML = this.initialHtml;
    this.message.set(null);
  }

  private fillEmpty(): void {
    this.loaded = null;
    this.noDirector.set(true);
    this.slug.set('');
    this.fonction.set('Directeur du laboratoire');
    this.titreMot.set('');
    this.motHtml.set('');
    this.initialHtml = '';
    this.titreCitation.set('Notre vision');
    this.citation.set('');
    this.telephone.set('');
    this.signatureUrl.set(null);
    this.portraitUrl.set(null);
    this.signatureFile.set(null);
    this.portraitFile.set(null);
    this.removeSignature.set(false);
    this.removePortrait.set(false);
    this.career.set([]);
    this.savedSnapshot.set(this.snapshot());
  }

  private fill(d: LabDirector): void {
    this.loaded = d;
    this.noDirector.set(false);
    this.slug.set(d.chercheur.slug);
    this.fonction.set(d.fonction);
    this.titreMot.set(d.titreMot ?? '');
    this.motHtml.set(sanitizeRichText(d.motHtml));
    this.initialHtml = this.motHtml();
    this.titreCitation.set(d.titreCitation ?? '');
    this.citation.set(d.citation ?? '');
    this.telephone.set(d.telephone ?? '');
    this.signatureUrl.set(d.signatureUrl);
    this.portraitUrl.set(d.portraitUrl);
    this.signatureFile.set(null);
    this.portraitFile.set(null);
    this.removeSignature.set(false);
    this.removePortrait.set(false);
    this.career.set(d.parcours.map(({ id: _id, ...c }) => ({ ...c, key: this.nextKey++, current: !c.dateFin })));
    this.savedSnapshot.set(this.snapshot());
  }
}
