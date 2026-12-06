import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../environments/environment';

/** Grades d'enseignant-chercheur (mêmes codes que la fiche chercheur et le rapport F3). */
export const GRADE_LABEL: Record<string, string> = {
  PR: 'Professeur', MC: 'Maître de conférences', MT: 'Maître technologue',
  MA: 'Maître assistant', TE: 'Technologue', AS: 'Assistant',
};

export type RoleRequestStatus = 'EN_ATTENTE' | 'ACCEPTEE' | 'REFUSEE' | 'ANNULEE';

export interface RoleRequest {
  id: number;
  compteId: number;
  prenom: string;
  nom: string;
  email: string;
  roleActuel: string;
  grade: string;
  telephone: string;
  institution: string;
  axes: { id: number; nom: string }[];
  message: string | null;
  statut: RoleRequestStatus;
  motifRefus: string | null;
  dateDemande: string;
  dateTraitement: string | null;
  traitePar: string | null;
  chercheurId: number | null;
}

export interface RoleRequestInput {
  grade: string;
  telephone: string;
  institution: string;
  domaineIds: number[];
  message: string;
}

/**
 * Demande de rôle chercheur : un compte « Utilisateur » se déclare membre du LIMTIC,
 * l'administration accepte (rôle Chercheur et fiche en brouillon) ou refuse avec un motif.
 */
@Injectable({ providedIn: 'root' })
export class RoleRequestService {
  private readonly http = inject(HttpClient);
  private readonly mine$ = `${environment.apiUrl}/compte/demande-chercheur`;
  private readonly admin$ = `${environment.apiUrl}/admin/demandes-chercheur`;

  /** Dernière demande du compte connecté, `null` s'il n'en a jamais fait. */
  mine(): Observable<RoleRequest | null> {
    return this.http.get<RoleRequest | null>(this.mine$, { observe: 'response' }).pipe(map(r => (r.status === 204 ? null : r.body)));
  }

  submit(input: RoleRequestInput): Observable<RoleRequest> {
    return this.http.post<RoleRequest>(this.mine$, input);
  }

  cancel(): Observable<RoleRequest> {
    return this.http.delete<RoleRequest>(this.mine$);
  }

  pending(): Observable<RoleRequest[]> {
    return this.http.get<RoleRequest[]>(this.admin$, { params: { statut: 'EN_ATTENTE' } });
  }

  accept(id: number): Observable<RoleRequest> {
    return this.http.post<RoleRequest>(`${this.admin$}/${id}/accepter`, {});
  }

  refuse(id: number, motif: string): Observable<RoleRequest> {
    return this.http.post<RoleRequest>(`${this.admin$}/${id}/refuser`, { motif });
  }
}
