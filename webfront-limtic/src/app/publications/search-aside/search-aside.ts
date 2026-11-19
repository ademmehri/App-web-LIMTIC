import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PublicationResponse } from '../../models/publication.model';
import { ResearcherSummary } from '../../models/researcher.model';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { gradeLabel } from '../../researchers/researcher-labels';
import { FacetValue, SearchHit } from '../../services/publication-search.service';
import { AuthorIndex } from '../author-match';
import { RecommendationsPanel } from '../recommendations-panel/recommendations-panel';
import { RecommendationsStore } from '../recommendations-store';

/** Colonne de droite : recommandations (ou publications récentes), chercheurs actifs, axes liés. */
@Component({
  selector: 'app-search-aside',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ResearcherAvatar, RecommendationsPanel],
  templateUrl: './search-aside.html',
  styleUrl: './search-aside.css',
})
export class SearchAside {
  readonly hits = input<SearchHit[]>([]);
  readonly recent = input<PublicationResponse[]>([]);
  readonly authors = input<AuthorIndex | null>(null);
  readonly axes = input<FacetValue[]>([]);
  readonly selectedAxes = input<string[]>([]);
  readonly addAxis = output<string>();

  protected readonly store = inject(RecommendationsStore);
  protected readonly gradeLabel = gradeLabel;

  /** Les 4 chercheurs du LIMTIC les plus présents dans les résultats. */
  protected readonly activeResearchers = computed(() => {
    const index = this.authors();
    if (!index) return [];
    const counts = new Map<string, { r: ResearcherSummary; n: number }>();
    for (const h of this.hits()) {
      const r = index.find(h.pub.auteurNomComplet);
      if (!r) continue;
      const cur = counts.get(r.slug) ?? { r, n: 0 };
      cur.n++;
      counts.set(r.slug, cur);
    }
    return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 4);
  });

  protected readonly relatedAxes = computed(() =>
    this.axes().filter(a => !this.selectedAxes().includes(a.value)).slice(0, 8));
}
