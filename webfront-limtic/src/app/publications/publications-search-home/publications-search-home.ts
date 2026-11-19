import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PublicationResponse } from '../../models/publication.model';
import { Icon } from '../../shared/icon/icon';
import { Loadable } from '../../researchers/loadable';
import { DomaineSimple } from '../../services/recommandationservice';
import { RecommendationsPanel } from '../recommendations-panel/recommendations-panel';
import { RecommendationsStore } from '../recommendations-store';
import { SearchState, TYPE_OPTIONS } from '../search-state';

interface Shortcut {
  label: string;
  search: Partial<SearchState>;
}

/** Contenu de l'accueil de recherche sous la barre : raccourcis, dernières publications, recommandations. */
@Component({
  selector: 'app-publications-search-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, RecommendationsPanel],
  templateUrl: './publications-search-home.html',
  styleUrl: './publications-search-home.css',
})
export class PublicationsSearchHome {
  readonly latest = input.required<Loadable<PublicationResponse[]>>();
  readonly axes = input<DomaineSimple[]>([]);
  /** Vrai si l'API renseigne le type des publications (sinon les raccourcis de type sont masqués). */
  readonly hasTypes = input(false);
  readonly shortcut = output<Partial<SearchState>>();
  readonly showAll = output<void>();

  protected readonly store = inject(RecommendationsStore);
  protected readonly skeletons = [0, 1, 2, 3];
  protected readonly latestList = computed(() => {
    const l = this.latest();
    return l.status === 'ok' ? l.data : [];
  });

  protected readonly shortcuts = computed<Shortcut[]>(() => {
    const since = new Date().getFullYear() - 2;
    const types: Shortcut[] = this.hasTypes()
      ? [
          { label: 'Articles de revue', search: { type: 'REVUE' } },
          { label: 'Conférences', search: { type: 'CONFERENCE' } },
          { label: 'Thèses', search: { type: 'THESE' } },
        ]
      : [];
    return [
      ...types,
      { label: `Depuis ${since}`, search: { annee: `${since}-`, tri: 'recent' } },
      ...this.axes().slice(0, 6).map(a => ({ label: a.nom, search: { q: a.nom, mode: 'sens' as const } })),
    ];
  });

  protected meta(p: PublicationResponse): string {
    const type = p.type ? TYPE_OPTIONS.find(t => t.value === p.type)?.label : null;
    return type ? `${type} · ${p.anneePublication}` : String(p.anneePublication);
  }
}
