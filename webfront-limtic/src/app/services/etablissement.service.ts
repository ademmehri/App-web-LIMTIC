import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { MembersApi } from './api/members-api.service';

/** Établissement de rattachement des membres (référentiel de l'administration). */
export interface Etablissement {
  id: number;
  nom: string;
  universite: string | null;
  ville: string | null;
}

export type EtablissementInput = Omit<Etablissement, 'id'>;

/**
 * Référentiel des établissements : GET/POST/PUT/DELETE /api/admin/etablissements (administrateur, directeur).
 * Les fiches et l'import retrouvent un établissement par son nom (« ISI » ou « ISI, Université… ») : après chaque
 * modification, le cache des listes est vidé pour que la correspondance utilise le référentiel à jour.
 */
@Injectable({ providedIn: 'root' })
export class EtablissementService {
  private readonly http = inject(HttpClient);
  private readonly members = inject(MembersApi);
  private readonly api = `${environment.apiUrl}/admin/etablissements`;

  list(): Observable<Etablissement[]> {
    return this.http.get<Etablissement[]>(this.api);
  }

  create(input: EtablissementInput): Observable<Etablissement> {
    return this.http.post<Etablissement>(this.api, input).pipe(tap(() => this.members.invalidate()));
  }

  update(id: number, input: EtablissementInput): Observable<Etablissement> {
    return this.http.put<Etablissement>(`${this.api}/${id}`, input).pipe(tap(() => this.members.invalidate()));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.api}/${id}`).pipe(tap(() => this.members.invalidate()));
  }
}
