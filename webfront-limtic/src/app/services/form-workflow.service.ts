import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';

import { environment } from '../../environments/environment';

export type FormCategory = 'chercheurs' | 'doctorants' | 'masteriens' | 'cadres';

/**
 * Circuit de validation des fiches (POST /api/forms/{categorie}/{id}/soumettre puis /valider). Seules les fiches
 * validées sont publiques. Le back applique la règle des quatre yeux : l'auteur d'une saisie ne la valide pas
 * lui-même (sauf le directeur) ; son message d'erreur est alors relayé tel quel.
 */
@Injectable({ providedIn: 'root' })
export class FormWorkflowService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/forms`;

  /** Soumet la fiche si elle est encore en brouillon (déjà soumise : rien à faire). */
  submit(categorie: FormCategory, id: number): Observable<void> {
    return this.http.post<unknown>(`${this.api}/${categorie}/${id}/soumettre`, {}).pipe(
      map(() => undefined),
      catchError((e: HttpErrorResponse) => (e.status === 400 && /brouillon/i.test(JSON.stringify(e.error ?? '')) ? of(undefined) : throwError(() => e))),
    );
  }

  /** Soumet (si besoin) puis valide : la fiche apparaît sur le site. */
  validate(categorie: FormCategory, id: number): Observable<void> {
    return this.submit(categorie, id).pipe(
      switchMap(() => this.http.post<unknown>(`${this.api}/${categorie}/${id}/valider`, {})),
      map(() => undefined),
      // Déjà validée : rien à faire.
      catchError((e: HttpErrorResponse) => (e.status === 400 && /actuel : (VALIDE|VERROUILLE)/.test(JSON.stringify(e.error ?? '')) ? of(undefined) : throwError(() => e))),
    );
  }

  /** Statut demandé par le formulaire d'administration (BROUILLON : aucune action). */
  apply(categorie: FormCategory, id: number, statut: 'BROUILLON' | 'SOUMIS' | 'VALIDE'): Observable<void> {
    return statut === 'VALIDE' ? this.validate(categorie, id) : statut === 'SOUMIS' ? this.submit(categorie, id) : of(undefined);
  }
}
