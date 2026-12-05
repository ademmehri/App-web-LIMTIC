import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay } from 'rxjs';

import { Domaine } from '../../models/domain.model';
import { ResearchAxis, ResearcherSummary } from '../../models/researcher.model';
import { AdminService } from '../../services/admin-service';
import { ResearcherService } from '../../services/researcher.service';
import { PickOption } from '../ui/person-picker/person-picker';
import { environment } from '../../../environments/environment';
import { slugWithId } from '../../services/api/api-helpers';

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
      // Tous les chercheurs, même ceux dont la fiche n'est pas encore validée (sinon aucun encadrant à choisir
      // tant que les fiches sont en brouillon) ; à défaut, la liste publique.
      researchers: this.researchers.listForMembers().pipe(
        catchError(() => this.researchers.list()),
        catchError(() => of([] as ResearcherSummary[])),
      ),
      domaines: this.admin.getDomaines().pipe(catchError(() => of([] as Domaine[]))),
    }).pipe(
      map(({ researchers, domaines }) => {
        const fromResearchers = new Map<string, ResearchAxis>();
        researchers.forEach(r => r.axes.forEach(a => fromResearchers.set(a.slug, a)));
        const axes = domaines.length
          ? domaines.map(d => {
              // slug `{nom}-{id}` avec l'API des membres (partie Iheb), sinon le nom seul (jeu fictif)
              const slug = environment.membersApi ? slugWithId(d.nom, d.id) : slugify(d.nom);
              return fromResearchers.get(slug) ?? { slug, nom: d.nom };
            })
          : [...fromResearchers.values()];
        return {
          researchers,
          domaines,
          axes: axes.sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
          people: researchers.map(r => ({
            key: r.slug, name: `${r.prenom} ${r.nom}`, photo: r.photoUrl, kind: 'chercheur' as const,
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
