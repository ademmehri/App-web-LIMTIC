import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay } from 'rxjs';

import { Domaine } from '../../models/domain.model';
import { ResearchAxis, ResearcherSummary } from '../../models/researcher.model';
import { AdminService } from '../../services/admin-service';
import { ResearcherService } from '../../services/researcher.service';
import { PickOption } from '../ui/person-picker/person-picker';

export interface MemberOptions {
  /** Chercheurs proposés comme encadrants, intervenants ou auteurs internes. */
  people: PickOption[];
  researchers: ResearcherSummary[];
  /** Axes au format { slug, nom } (fiches étudiants, cadres, événements). */
  axes: ResearchAxis[];
  /** Axes au format back (id, nom) : rattachement des chercheurs. */
  domaines: Domaine[];
}

const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Listes de choix partagées par les formulaires (chargées une fois par session). */
@Injectable({ providedIn: 'root' })
export class MemberOptionsService {
  private readonly researchers = inject(ResearcherService);
  private readonly admin = inject(AdminService);
  private cache$: Observable<MemberOptions> | null = null;

  load(): Observable<MemberOptions> {
    this.cache$ ??= forkJoin({
      researchers: this.researchers.list().pipe(catchError(() => of([] as ResearcherSummary[]))),
      domaines: this.admin.getDomaines().pipe(catchError(() => of([] as Domaine[]))),
    }).pipe(
      map(({ researchers, domaines }) => {
        const fromResearchers = new Map<string, ResearchAxis>();
        researchers.forEach(r => r.axes.forEach(a => fromResearchers.set(a.slug, a)));
        const axes = domaines.length
          ? domaines.map(d => fromResearchers.get(slugify(d.nom)) ?? { slug: slugify(d.nom), nom: d.nom })
          : [...fromResearchers.values()];
        return {
          researchers,
          domaines,
          axes: axes.sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
          people: researchers.map(r => ({
            key: r.slug, name: `${r.prenom} ${r.nom}`, photo: r.photoUrl,
            detail: [r.axes[0]?.nom, r.etablissement].filter(Boolean).join(' · '),
          })),
        };
      }),
      shareReplay(1),
    );
    return this.cache$;
  }

  invalidate(): void {
    this.cache$ = null;
  }
}
