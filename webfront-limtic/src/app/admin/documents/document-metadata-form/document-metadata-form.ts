import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { DocumentDto, DocumentMetadata } from '../../../models/document.model';
import { PublicationResponse } from '../../../models/publication.model';
import { Icon } from '../../../shared/icon/icon';
import { AuthorMatcher } from '../author-matcher/author-matcher';
import { LabPerson } from '../author-matcher/lab-people.service';
import { LANGUAGES } from '../document-format';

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

  protected readonly languages = LANGUAGES;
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
