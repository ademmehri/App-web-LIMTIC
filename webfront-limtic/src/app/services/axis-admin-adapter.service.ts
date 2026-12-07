import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { AxisDetail, AxisSummary, AxisUpdate } from '../models/axis.model';
import { Domaine } from '../models/domain.model';
import { AdminService } from './admin-service';
import { AxisService } from './axis.service';
import { environment } from '../../environments/environment';
import { slugWithId } from './api/api-helpers';

export interface AxisRow {
  domaine: Domaine;
  /** Contenu éditorial (données fictives tant que l'entité « domaine » n'est pas enrichie). */
  extras: AxisSummary | null;
}

const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Un « domaine » côté back est un « axe de recherche » côté interface.
 * Nom et description : vrai CRUD (/domaines, /admin/domaines).
 * Responsables, sous-thèmes, images, galerie, phrase forte : AxisService (données fictives
 * en développement, PUT /api/admin/axes/{id} attendu côté back).
 */
@Injectable({ providedIn: 'root' })
export class AxisAdminAdapter {
  private readonly admin = inject(AdminService);
  private readonly axes = inject(AxisService);

  list(): Observable<AxisRow[]> {
    return forkJoin({
      domaines: this.admin.getDomaines(),
      extras: this.axes.list().pipe(map(o => o.axes), catchError(() => of([] as AxisSummary[]))),
    }).pipe(map(({ domaines, extras }) => domaines.map(d => ({ domaine: d, extras: this.match(d, extras) }))));
  }

  /** Axe complet : domaine réel + contenu éditorial (ou contenu vierge s'il n'existe pas encore). */
  load(id: number): Observable<{ domaine: Domaine; detail: AxisDetail; members: string[] }> {
    return forkJoin({
      domaine: this.admin.getDomaine(id),
      extras: this.axes.list().pipe(map(o => o.axes), catchError(() => of([] as AxisSummary[]))),
    }).pipe(switchMap(({ domaine, extras }) => {
      const found = this.match(domaine, extras);
      if (!found) return of({ domaine, detail: this.blank(domaine), members: [] as string[] });
      return forkJoin({
        detail: this.axes.get(found.slug).pipe(catchError(() => of(this.blank(domaine)))),
        members: this.axes.members(found.slug, 'chercheurs').pipe(map(list => list.map(m => m.slug)), catchError(() => of([] as string[]))),
      }).pipe(map(({ detail, members }) => ({
        domaine,
        detail: { ...detail, id: domaine.id, nom: domaine.nom, description: domaine.description || detail.description },
        members,
      })));
    }));
  }

  /** Enregistre d'abord le domaine (réel), puis le contenu éditorial ; signale si ce dernier n'a pas pu l'être. */
  save(domaineId: number, axis: AxisDetail, update: AxisUpdate, files: { main: File | null; second: File | null; gallery: File[] }):
    Observable<{ domaine: Domaine; detail: AxisDetail | null; error?: unknown }> {
    return this.admin.updateDomaine(domaineId, { nom: update.nom, description: update.description }).pipe(
      switchMap(domaine => this.axes.save(axis, update, files).pipe(
        map(detail => ({ domaine, detail: detail as AxisDetail | null })),
        catchError(error => of({ domaine, detail: null, error })),
      )),
    );
  }

  private match(d: Domaine, extras: AxisSummary[]): AxisSummary | null {
    const slug = slugify(d.nom);
    return extras.find(a => a.id === d.id) ?? extras.find(a => a.slug === slug || slugify(a.nom) === slug) ?? null;
  }

  private blank(d: Domaine): AxisDetail {
    return {
      id: d.id, nom: d.nom, slug: environment.membersApi ? slugWithId(d.nom, d.id) : slugify(d.nom), acronyme: null, description: d.description ?? '',
      imagePrincipale: null, imageSecondaire: null, responsables: [],
      compteurs: { chercheurs: 0, doctorants: 0, masteriens: 0, publications: 0, projets: 0 },
      presentation: null, phraseForte: null, sousThemes: [], galerie: [], apercuMembres: [],
    };
  }
}
