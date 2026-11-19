import { environment } from '../../environments/environment';
// src/app/services/recommandation.service.ts

import { Injectable }  from '@angular/core';
import { HttpClient }  from '@angular/common/http';
import { Observable }  from 'rxjs';

// ── Modèles ───────────────────────────────────────────────────────────────

export interface DomaineSimple {
  id:          number;
  nom:         string;
  description: string;
}

export interface PublicationRecommandee {
  id:       number;
  titre:    string;
  annee:    number;
  motsCles: string[];
  score:    number;   // 0–100
  raison:   string;   // explication IA
   resume:   string;  
}

export interface RecommandationResponse {
  recommandations: PublicationRecommandee[];
}

export interface DomainesInteretsRequest {
  domaineIds: number[];
}

// ── Service ───────────────────────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class RecommandationService {

  private readonly BASE_DOMAINES      = `${environment.apiUrl}/domaines`;
  private readonly BASE_COMPTE        = `${environment.apiUrl}/compte/domaines`;
  private readonly BASE_RECOMMANDER   = `${environment.apiUrl}/ia/recommander`;

  constructor(private http: HttpClient) {}

  // =========================================================================
  //  DOMAINES DISPONIBLES
  // =========================================================================

  /**
   * GET /api/domaines
   * Liste tous les domaines disponibles (pour les checkboxes du profil).
   */
  listerDomaines(): Observable<DomaineSimple[]> {
    return this.http.get<DomaineSimple[]>(this.BASE_DOMAINES);
  }

  // =========================================================================
  //  DOMAINES D'INTÉRÊT DE L'UTILISATEUR CONNECTÉ
  // =========================================================================

  /**
   * GET /api/compte/domaines
   * Récupère les domaines d'intérêt du compte connecté.
   */
  obtenirDomainesUtilisateur(): Observable<DomaineSimple[]> {
    return this.http.get<DomaineSimple[]>(this.BASE_COMPTE);
  }

  /**
   * PUT /api/compte/domaines
   * Remplace les domaines d'intérêt du compte connecté.
   * Body : { domaineIds: [1, 3, 5] }
   */
  mettreAJourDomaines(domaineIds: number[]): Observable<DomaineSimple[]> {
    const body: DomainesInteretsRequest = { domaineIds };
    return this.http.put<DomaineSimple[]>(this.BASE_COMPTE, body);
  }

  // =========================================================================
  //  RECOMMANDATIONS IA
  // =========================================================================

  /**
   * GET /api/ia/recommander
   * Retourne les publications recommandées selon les domaines d'intérêt
   * de l'utilisateur connecté (JWT requis).
   */
  recommanderPublications(): Observable<RecommandationResponse> {
    return this.http.get<RecommandationResponse>(this.BASE_RECOMMANDER);
  }
}