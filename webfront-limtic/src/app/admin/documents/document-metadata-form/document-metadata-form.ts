import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { DocumentDto, DocumentMetadata } from '../../../models/document.model';
import { PublicationResponse } from '../../../models/publication.model';
import { DocumentProposal, IaAssistant } from '../../../services/ia-assistant.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AuthorMatcher } from '../author-matcher/author-matcher';
import { LabPerson } from '../author-matcher/lab-people.service';
import { LANGUAGES } from '../document-format';

type IaKey = keyof DocumentMetadata;
const IA_LABELS: Record<IaKey, string> = {
  titre: 'Titre', auteurs: 'Auteurs', annee: 'Année', doi: 'DOI', langue: 'Langue',
  resumeFr: 'Résumé en français', resumeEn: 'Résumé en anglais', motsCles: 'Mots-clés',
};

const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Métadonnées d'un document, en sections ; les valeurs extraites sont signalées, rien n'est inventé. */
@Component({
  selector: 'app-document-metadata-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, AuthorMatcher],
  templateUrl: './document-metadata-form.html',
  styleUrls: ['./document-metadata-form.css', './document-link.css'],
})
export class DocumentMetadataForm {
  readonly doc = input.required<DocumentDto>();
  readonly value = input.required<DocumentMetadata>();
  readonly people = input<LabPerson[]>([]);
  readonly publications = input<PublicationResponse[] | null>(null);
  readonly readonly = input(false);
  readonly showErrors = input(false);
  readonly linkBusy = input(false);

  readonly valueChange = output<DocumentMetadata>();
  readonly attach = output<number>();
  readonly detach = output<void>();

  protected readonly ia = inject(IaAssistant);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly languages = LANGUAGES;
  /** Point 1 : proposition de l'IA, appliquée champ par champ (rien n'est enregistré sans « Enregistrer »). */
  protected readonly iaBusy = signal(false);
  /** Point 2 : traduction en cours vers ce résumé. */
  protected readonly translating = signal<'resumeFr' | 'resumeEn' | null>(null);
  protected readonly proposal = signal<DocumentProposal | null>(null);
  protected readonly iaRows = computed(() => {
    const p = this.proposal();
    if (!p) return [];
    const v = this.value();
    const rows: { key: IaKey; label: string; text: string; empty: boolean }[] = [];
    const add = (key: IaKey, proposed: unknown, text: string, current: unknown) => {
      const empty = current === null || current === '' || (Array.isArray(current) && !current.length) || (key === 'langue' && current === 'INCONNUE');
      if (proposed === null || proposed === undefined || proposed === '' || (Array.isArray(proposed) && !proposed.length)) return;
      if (JSON.stringify(proposed) === JSON.stringify(current)) return;
      rows.push({ key, label: IA_LABELS[key], text, empty });
    };
    add('titre', p.titre, p.titre ?? '', v.titre.trim());
    add('auteurs', p.auteurs, p.auteurs.join(', '), v.auteurs);
    add('annee', p.annee, String(p.annee ?? ''), v.annee);
    add('doi', p.doi, p.doi ?? '', v.doi.trim());
    add('langue', p.langue, p.langue === 'FR' ? 'Français' : 'Anglais', v.langue);
    add('resumeFr', p.resumeFr, p.resumeFr ?? '', v.resumeFr.trim());
    add('resumeEn', p.resumeEn, p.resumeEn ?? '', v.resumeEn.trim());
    add('motsCles', p.motsCles, p.motsCles.join(', '), v.motsCles);
    return rows;
  });
  protected readonly maxYear = new Date().getFullYear() + 1;
  protected readonly keyword = signal('');
  protected readonly pubQuery = signal('');

  protected readonly errors = computed(() => {
    const v = this.value();
    return {
      titre: !v.titre.trim() ? 'Le titre est obligatoire.' : null,
      auteurs: !v.auteurs.length ? 'Ajoutez au moins un auteur.' : null,
      annee: !v.annee ? 'L’année est obligatoire.' : v.annee < 1900 || v.annee > this.maxYear ? `Année entre 1900 et ${this.maxYear}.` : null,
    };
  });
  protected readonly doiUrl = computed(() => {
    const doi = this.value().doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
    return /^10\.\d{4,9}\/\S+$/.test(doi) ? `https://doi.org/${doi}` : null;
  });
  protected readonly fromAuthor = computed(() => ({
    fr: !!this.doc().resumeFr?.trim() && this.value().resumeFr === this.doc().resumeFr,
    en: !!this.doc().resumeEn?.trim() && this.value().resumeEn === this.doc().resumeEn,
  }));
  protected readonly linked = computed(() => {
    const id = this.doc().publicationId;
    if (id === null) return null;
    const p = (this.publications() ?? []).find(x => x.id === id);
    return { id, titre: p?.titre ?? `Publication n° ${id}`, annee: p?.anneePublication ?? null, auteur: p?.auteurNomComplet ?? null };
  });
  protected readonly pubResults = computed(() => {
    const q = norm(this.pubQuery().trim());
    const list = this.publications() ?? [];
    if (!q) {
      const title = norm(this.value().titre);
      return list.filter(p => title && norm(p.titre) === title).slice(0, 3);
    }
    return list.filter(p => norm(`${p.titre} ${p.doi ?? ''} ${p.anneePublication ?? ''} ${p.auteurNomComplet ?? ''}`).includes(q)).slice(0, 6);
  });

  constructor() {
    this.ia.check();
  }

  protected proposeWithIa(): void {
    this.iaBusy.set(true);
    this.ia.documentMetadata(this.doc().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: p => {
        this.iaBusy.set(false);
        this.proposal.set(p);
        if (!this.iaRows().length) this.toast.info('L’IA ne propose rien de plus que les valeurs actuelles.');
      },
      error: err => { this.iaBusy.set(false); this.toast.error(httpErrorMessage(err, 'L’IA n’a pas pu lire ce document.')); },
    });
  }

  /** Traduit l'autre résumé vers celui-ci ; le texte reste modifiable avant l'enregistrement. */
  protected translate(target: 'resumeFr' | 'resumeEn'): void {
    const source = target === 'resumeFr' ? this.value().resumeEn : this.value().resumeFr;
    if (!source.trim()) return;
    this.translating.set(target);
    this.ia.translate(source, target === 'resumeFr' ? 'FR' : 'EN').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: texte => {
        this.translating.set(null);
        this.set(target, texte);
        this.toast.info('Traduction proposée par l’IA : relisez-la avant d’enregistrer.');
      },
      error: err => { this.translating.set(null); this.toast.error(httpErrorMessage(err, 'La traduction a échoué.')); },
    });
  }

  /** Applique une proposition ; plusieurs clés à la fois pour « Remplir les champs vides ». */
  protected applyIa(keys: IaKey[]): void {
    const p = this.proposal();
    if (!p || !keys.length) return;
    const next = { ...this.value() } as Record<IaKey, unknown>;
    for (const k of keys) {
      const val = p[k as keyof DocumentProposal];
      next[k] = val ?? next[k];
    }
    this.valueChange.emit(next as unknown as DocumentMetadata);
    if (!this.iaRows().length) this.proposal.set(null);
  }

  protected applyIaEmpty(): void {
    this.applyIa(this.iaRows().filter(r => r.empty).map(r => r.key));
  }

  protected iaEmptyCount(): number {
    return this.iaRows().filter(r => r.empty).length;
  }

  protected line(...parts: (string | number | null | undefined)[]): string {
    return parts.filter(Boolean).join(' · ');
  }

  protected set<K extends keyof DocumentMetadata>(key: K, val: DocumentMetadata[K]): void {
    this.valueChange.emit({ ...this.value(), [key]: val });
  }

  protected setYear(raw: string): void {
    const n = Number.parseInt(raw, 10);
    this.set('annee', Number.isFinite(n) ? n : null);
  }

  protected onKeywordKey(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
      e.preventDefault();
      this.addKeyword();
    } else if (e.key === 'Backspace' && !this.keyword() && this.value().motsCles.length) {
      this.set('motsCles', this.value().motsCles.slice(0, -1));
    }
  }

  protected addKeyword(): void {
    const parts = this.keyword().split(/[,;]/).map(s => s.trim()).filter(Boolean);
    const existing = new Set(this.value().motsCles.map(k => k.toLowerCase()));
    const next = [...this.value().motsCles, ...parts.filter(p => !existing.has(p.toLowerCase()))];
    if (next.length !== this.value().motsCles.length) this.set('motsCles', next);
    this.keyword.set('');
  }

  protected removeKeyword(i: number): void {
    this.set('motsCles', this.value().motsCles.filter((_, j) => j !== i));
  }
}
