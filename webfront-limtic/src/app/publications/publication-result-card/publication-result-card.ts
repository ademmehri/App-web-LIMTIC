import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PublicationResponse } from '../../models/publication.model';
import { PublicationRanking } from '../../models/researcher.model';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { rankingHelp, rankingTone } from '../../researchers/researcher-labels';
import { PublicationService } from '../../services/publication-service';
import { SearchHit } from '../../services/publication-search.service';
import { AuthorIndex, splitName } from '../author-match';
import { HighlightText } from '../highlight-text';
import { highlight } from '../text-utils';
import { TYPE_OPTIONS } from '../search-state';

/** Référence interne lisible : LIMTIC-2025-014. */
export function referenceOf(p: PublicationResponse): string {
  return `LIMTIC-${p.anneePublication}-${String(p.id).padStart(3, '0')}`;
}

@Component({
  selector: 'app-publication-result-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar, HighlightText],
  templateUrl: './publication-result-card.html',
  styleUrls: ['./publication-result-card.css', './publication-result-card-actions.css', '../../shared/ranking-badge.css'],
})
export class PublicationResultCard {
  readonly hit = input.required<SearchHit>();
  readonly rank = input.required<number>();
  readonly terms = input<string[]>([]);
  readonly authors = input<AuthorIndex | null>(null);
  readonly cite = output<PublicationResponse>();
  readonly similar = output<PublicationResponse>();

  private readonly pubs = inject(PublicationService);

  protected readonly p = computed(() => this.hit().pub);
  protected readonly reference = computed(() => referenceOf(this.p()));
  protected readonly titleSegments = computed(() => highlight(this.p().titre || 'Sans titre', this.terms()));
  protected readonly excerptSegments = computed(() => highlight(this.hit().extrait, this.terms()));
  protected readonly pdfUrl = computed(() => (this.p().aunFichierPdf ? this.pubs.getPdfUrl(this.p().id) : null));

  /** Auteur(s) : un seul nom fourni par l'API actuelle. */
  protected readonly author = computed(() => {
    const name = this.p().auteurNomComplet?.trim() || '';
    const researcher = this.authors()?.find(name) ?? null;
    const { prenom, nom } = researcher ?? splitName(name);
    return { name: researcher ? `${researcher.prenom} ${researcher.nom}` : name, prenom, nom, researcher };
  });

  protected readonly source = computed(() => {
    const p = this.p();
    return [p.venue, p.editeur].filter(Boolean).join(' · ');
  });

  protected readonly typeLabel = computed(() => {
    const t = this.p().type;
    return t ? TYPE_OPTIONS.find(o => o.value === t)?.label ?? null : null;
  });

  protected readonly ranking = computed(() => {
    const c = this.p().classement as PublicationRanking | null | undefined;
    if (!c) return null;
    return { label: c.systeme === 'CORE' ? `CORE ${c.niveau}` : c.niveau, tone: rankingTone(c), help: rankingHelp(c) };
  });

  protected readonly keywords = computed(() => (this.p().motsCles ?? []).slice(0, 3));
}
