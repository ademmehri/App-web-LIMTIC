import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, delay, finalize, from, map, switchMap } from 'rxjs';

import { environment } from '../../environments/environment';
import { LabDirector, LabDirectorUpdate } from '../models/director.model';
import { idFromSlug } from './api/api-helpers';
import { MembersApi } from './api/members-api.service';
import { ChercheurDetailDto, toResearcherProfile } from './api/members.api';

/**
 * Directeur (partie Iheb) : GET /api/public/directeur renvoie la fiche du chercheur marqué
 * « directeur », avec `motDuDirecteur`. Parcours, citation, signature et portrait ne sont pas
 * gérés par le back : ils restent vides (sections masquées).
 */
function toDirector(d: ChercheurDetailDto): LabDirector {
  return {
    chercheur: toResearcherProfile(d),
    fonction: 'Directeur du laboratoire',
    titreMot: null,
    motHtml: d.motDuDirecteur ? textToHtml(d.motDuDirecteur) : null,
    titreCitation: null,
    citation: null,
    signatureUrl: null,
    portraitUrl: null,
    telephone: d.telephone,
    parcours: [],
  };
}

/** Réponse de /api/laboratoire/directeur : même forme que LabDirector, fiche chercheur au format du back. */
type DirectionDto = Omit<LabDirector, 'chercheur'> & { chercheur: ChercheurDetailDto };

function fromDirection(d: DirectionDto): LabDirector {
  return { ...d, chercheur: toResearcherProfile(d.chercheur), motHtml: d.motHtml ? textToHtml(d.motHtml) : null, parcours: d.parcours ?? [] };
}

/** Le back stocke du texte : paragraphes séparés par une ligne vide, caractères HTML échappés. */
function textToHtml(text: string): string {
  if (/<\/?(p|h3|ul|ol|strong|em|a)\b/i.test(text)) return text;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text.split(/\n\s*\n/).map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
}

type MockModule = typeof import('../mocks/director.mock');

/**
 * Direction du laboratoire : contenu public et mise à jour (administration).
 * En développement, `environment.useMocks` utilise les données de `src/app/mocks/`.
 */
@Injectable({ providedIn: 'root' })
export class DirectorService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));

  /** GET /api/laboratoire/directeur */
  private readonly members = inject(MembersApi);

  get(): Observable<LabDirector> {
    // pas de markNotFound : la fiche du directeur sert aussi à l’organigramme de /laboratoire
    if (environment.directionApi) {
      return this.http.get<DirectionDto>(`${environment.apiUrl}/laboratoire/directeur`).pipe(map(fromDirection));
    }
    if (environment.membersApi) return this.members.directeur().pipe(map(toDirector));
    return this.fromMock(m => m.mockDirector())
      ?? this.http.get<LabDirector>(`${environment.apiUrl}/laboratoire/directeur`);
  }

  /**
   * Écran de gestion (GET /api/admin/laboratoire/directeur) : le directeur désigné, même si sa fiche
   * n'est pas encore validée ; `null` si aucun directeur n'est désigné (réponse 204).
   */
  getForAdmin(): Observable<LabDirector | null> {
    if (environment.directionApi) {
      return this.http.get<DirectionDto>(`${environment.apiUrl}/admin/laboratoire/directeur`, { observe: 'response' })
        .pipe(map((r: HttpResponse<DirectionDto>) => (r.status === 204 || !r.body ? null : fromDirection(r.body))));
    }
    return this.get();
  }

  /**
   * PUT /api/admin/laboratoire/directeur — multipart :
   * `donnees` (JSON LabDirectorUpdate), `signature` et `portrait` (fichiers facultatifs).
   */
  save(update: LabDirectorUpdate, signature: File | null, portrait: File | null): Observable<LabDirector> {
    if (environment.directionApi) {
      // La fiche choisie devient celle du directeur ; elle n'est pas renvoyée en validation.
      return this.http.put<DirectionDto>(`${environment.apiUrl}/admin/laboratoire/directeur`, this.form(update, signature, portrait))
        .pipe(map(d => { this.members.invalidate(); return fromDirection(d); }));
    }
    if (environment.membersApi) {
      // PUT partiel de la fiche chercheur : seuls « directeur », le mot et le téléphone sont enregistrés
      const id = idFromSlug(update.chercheurSlug);
      const body = { directeur: true, motDuDirecteur: update.motHtml, telephone: update.telephone };
      return this.http.put(`${environment.apiUrl}/admin/chercheurs/${id}`, body).pipe(
        switchMap(() => { this.members.invalidate(); return this.get(); }),
      );
    }
    const mock = this.fromMock(m => m.mockSaveDirector(update));
    if (mock) return mock;
    return this.http.put<LabDirector>(`${environment.apiUrl}/admin/laboratoire/directeur`, this.form(update, signature, portrait));
  }

  private form(update: LabDirectorUpdate, signature: File | null, portrait: File | null): FormData {
    const form = new FormData();
    form.append('donnees', new Blob([JSON.stringify(update)], { type: 'application/json' }));
    if (signature) form.append('signature', signature);
    if (portrait) form.append('portrait', portrait);
    return form;
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/director.mock')).pipe(map(pick), delay(this.isServer ? 0 : 250), finalize(done));
  }
}
