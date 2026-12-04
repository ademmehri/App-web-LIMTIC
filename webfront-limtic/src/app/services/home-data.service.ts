import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay } from 'rxjs';

import { PublicationService } from './publication-service';
import { PublicStatsService } from './public-stats.service';
import { ProjectService } from './project.service';
import { PublicationResponse } from '../models/publication.model';

/** Chiffres clés : `null` = donnée non fournie par l'API (jamais de valeur inventée). */
export interface KeyFigures {
  chercheurs: number | null;
  publications: number | null;
  doctorants: number | null;
  projets: number | null;
}

/** Contenu de la carte flottante du hero. */
export interface HeroHighlight {
  kind: 'event' | 'publication';
  title: string;
  date: string | null;
  author: string | null;
  link: string;
}

/**
 * Agrège les données publiques utilisées par l'accueil.
 * Les publications publiées sont partagées entre le hero et la section
 * « Publications récentes » (un seul appel HTTP).
 */
@Injectable({ providedIn: 'root' })
export class HomeDataService {
  private readonly pubs = inject(PublicationService);
  private readonly projects = inject(ProjectService);
  private readonly stats = inject(PublicStatsService);

  /**
   * GET /api/publications (statut PUBLIEE).
   * Renvoie un flux partagé NEUF à chaque appel : la page d'accueil l'appelle
   * une fois par affichage et le transmet au hero (un seul appel HTTP,
   * pas de cache périmé entre deux navigations).
   */
  publications(): Observable<PublicationResponse[]> {
    return this.pubs.listerPubliees().pipe(shareReplay({ bufferSize: 1, refCount: false }));
  }

  /**
   * Chiffres clés du hero : GET /api/public/stats (chercheurs, doctorants, publications validées, projets),
   * les mêmes chiffres que la présentation du laboratoire ; une valeur null masque le chiffre.
   */
  keyFigures(publications$: Observable<PublicationResponse[]>): Observable<KeyFigures> {
    return this.stats.stats().pipe(
      map(s => ({ chercheurs: s.chercheurs, doctorants: s.doctorants, publications: s.publications, projets: s.projets })),
      catchError(() => this.computedFigures(publications$)),
    );
  }

  /** Repli sans GET /api/public/stats : publications et projets comptés côté client, le reste masqué. */
  private computedFigures(publications$: Observable<PublicationResponse[]>): Observable<KeyFigures> {
    return forkJoin({
      publications: publications$.pipe(
        map(list => list.length),
        catchError(() => of(null)),
      ),
      projets: this.projects.count().pipe(
        catchError(() => of(null)),
      ),
    }).pipe(
      map(({ publications, projets }) => ({
        chercheurs: null,
        doctorants: null,
        publications,
        projets,
      })),
    );
  }

  /**
   * Carte « à la une » : prochain événement si l'API en fournit un
   * (aucun endpoint événement à ce jour), sinon la dernière publication.
   * Émet `null` si rien n'est disponible : la carte est alors masquée.
   */
  highlight(publications$: Observable<PublicationResponse[]>): Observable<HeroHighlight | null> {
    return publications$.pipe(
      map(list => {
        const latest = [...list].sort(
          (a, b) => (b.dateCreation ?? '').localeCompare(a.dateCreation ?? ''),
        )[0];
        if (!latest) return null;
        return {
          kind: 'publication' as const,
          title: latest.titre,
          date: latest.dateCreation ?? null,
          author: latest.auteurNomComplet?.trim() || null,
          link: '/publications',
        };
      }),
      catchError(() => of(null)),
    );
  }
}
