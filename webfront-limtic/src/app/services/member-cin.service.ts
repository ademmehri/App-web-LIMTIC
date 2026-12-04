import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../environments/environment';

export type CinKind = 'chercheurs' | 'doctorants' | 'masteriens' | 'cadres';

/** Un CIN renvoyé par les listes est masqué (« •••• 1234 »). */
export const isMaskedCin = (cin: string | null | undefined): boolean => !!cin && cin.startsWith('••••');

/** CIN à envoyer au back : `null` (inchangé) tant que l'administrateur n'a pas saisi un nouveau CIN. */
export const cinToSend = (cin: string | null | undefined): string | null => (cin && /^\d{8}$/.test(cin) ? cin : null);

/**
 * Consultation du CIN en clair : GET /api/admin/{type}/{id}/cin, réservé à l'administration (ADMIN, DIRECTEUR)
 * et inscrit au journal d'audit à chaque appel.
 */
@Injectable({ providedIn: 'root' })
export class MemberCinService {
  private readonly http = inject(HttpClient);

  reveal(kind: CinKind, id: number): Observable<string | null> {
    return this.http.get<{ cin: string | null }>(`${environment.apiUrl}/admin/${kind}/${id}/cin`).pipe(map(r => r.cin));
  }
}
