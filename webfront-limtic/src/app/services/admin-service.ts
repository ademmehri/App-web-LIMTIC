import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { Compte, CompteCreation, Role } from '../models/compte.model';
import { Domaine } from '../models/domain.model';
import { Chercheur } from '../models/moderator.model';
import { PublicationResponse } from '../models/publication.model';

/**
 * Ne garde que les champs publics d'un compte. Le back renvoie encore l'entité
 * `Compte` complète (hash du mot de passe compris) : ce champ est écarté dès la
 * réception pour ne jamais être stocké, affiché ni journalisé côté front.
 */
export function toCompte(raw: unknown): Compte {
  const r = (raw ?? {}) as Partial<Compte> & { actif?: boolean };
  return {
    id: Number(r.id),
    email: r.email ?? '',
    nom: r.nom ?? '',
    prenom: r.prenom ?? '',
    role: (r.role ?? 'ROLE_UTILISATEUR') as Role,
    actif: r.actif !== false,
    dateCreation: (r as { dateCreation?: string }).dateCreation ?? null,
  };
}

export function toChercheur(raw: unknown): Chercheur {
  const r = (raw ?? {}) as Chercheur;
  return { ...r, compte: toCompte(r.compte), domaines: r.domaines ?? [] };
}

export interface ChercheurCreation {
  nom: string;
  prenom: string;
  email: string;
  motDePasse: string;
  /** Mot de passe choisi par l'administration : à changer à la première connexion. */
  motDePasseProvisoire?: boolean;
  telephone: string;
  institution: string;
  domaineIds: number[];
  /** Colonnes du rapport F3 (facultatives à l'enregistrement, exigées à la validation). CIN null : inchangé. */
  cin?: string | null;
  grade?: string | null;
  dateEntree?: string | null;
  etablissementId?: number | null;
}

/** Référentiel grade → corps (GET /api/admin/grade-corps). */
export interface GradeCorps { id: number; grade: string; corps: 'A' | 'B' | null }

export type ChercheurUpdate = Omit<ChercheurCreation, 'email' | 'motDePasse' | 'motDePasseProvisoire'>;

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly baseUrl = environment.apiUrl;
  private readonly apiUrl = `${this.baseUrl}/admin`;

  constructor(private http: HttpClient) {}

  // ── Chercheurs ─────────────────────────────────────────────────────
  getChercheurs(): Observable<Chercheur[]> {
    return this.http.get<unknown[]>(`${this.apiUrl}/chercheurs`).pipe(map(list => (list ?? []).map(toChercheur)));
  }

  getGradesCorps(): Observable<GradeCorps[]> {
    return this.http.get<GradeCorps[]>(`${this.apiUrl}/grade-corps`);
  }

  getChercheur(id: number): Observable<Chercheur> {
    return this.http.get<unknown>(`${this.apiUrl}/chercheurs/${id}`).pipe(map(toChercheur));
  }

  createChercheur(request: ChercheurCreation): Observable<Chercheur> {
    return this.http.post<unknown>(`${this.apiUrl}/chercheurs`, request).pipe(map(toChercheur));
  }

  updateChercheur(id: number, request: ChercheurUpdate): Observable<Chercheur> {
    return this.http.put<unknown>(`${this.apiUrl}/chercheurs/${id}`, request).pipe(map(toChercheur));
  }

  /** POST /api/admin/chercheurs/{id}/photo (multipart `photo`, BUG-15). */
  uploadChercheurPhoto(id: number, photo: File): Observable<{ photoUrl: string }> {
    const form = new FormData();
    form.append('photo', photo);
    return this.http.post<{ photoUrl: string }>(`${this.apiUrl}/chercheurs/${id}/photo`, form);
  }

  deleteChercheur(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/chercheurs/${id}`);
  }

  searchChercheurs(term: string): Observable<Chercheur[]> {
    return this.http.get<unknown[]>(`${this.apiUrl}/chercheurs/search`, { params: { q: term } })
      .pipe(map(list => (list ?? []).map(toChercheur)));
  }

  // ── Publications ───────────────────────────────────────────────────
  getPublications(): Observable<PublicationResponse[]> {
    return this.http.get<PublicationResponse[]>(`${this.apiUrl}/publications`);
  }

  getPublication(id: number): Observable<PublicationResponse> {
    return this.http.get<PublicationResponse>(`${this.baseUrl}/publications/${id}`);
  }

  createPublication(request: FormData): Observable<PublicationResponse> {
    return this.http.post<PublicationResponse>(`${this.baseUrl}/publications`, request);
  }

  updatePublication(id: number, request: FormData): Observable<PublicationResponse> {
    return this.http.put<PublicationResponse>(`${this.baseUrl}/publications/${id}`, request);
  }

  deletePublication(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/publications/${id}`);
  }

  /** `motif` est obligatoire dans l'interface pour un rejet ; le back l'ignore tant que ChangerStatutRequest ne le déclare pas. */
  changeStatutPublication(id: number, statut: 'PUBLIEE' | 'REJETEE' | 'EN_ATTENTE', motif?: string): Observable<PublicationResponse> {
    const body = motif ? { statut, motif } : { statut };
    return this.http.patch<PublicationResponse>(`${this.apiUrl}/publications/${id}/statut`, body);
  }

  // ── Axes de recherche (entité « domaine » côté back) ──────────────
  getDomaines(): Observable<Domaine[]> {
    return this.http.get<Domaine[]>(`${this.baseUrl}/domaines`);
  }

  /** GET /api/voir/domaines/{id} (DomaineController) : il n'existe pas de GET /api/domaines/{id}. */
  getDomaine(id: number): Observable<Domaine> {
    return this.http.get<Domaine>(`${this.baseUrl}/voir/domaines/${id}`);
  }

  createDomaine(request: { nom: string; description: string }): Observable<Domaine> {
    return this.http.post<Domaine>(`${this.apiUrl}/domaines`, request);
  }

  updateDomaine(id: number, request: { nom: string; description: string }): Observable<Domaine> {
    return this.http.put<Domaine>(`${this.apiUrl}/domaines/${id}`, request);
  }

  deleteDomaine(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/domaines/${id}`);
  }

  // ── Comptes ────────────────────────────────────────────────────────
  getComptes(): Observable<Compte[]> {
    return this.http.get<unknown[]>(`${this.apiUrl}/comptes`).pipe(map(list => (list ?? []).map(toCompte)));
  }

  getCompte(id: number): Observable<Compte> {
    return this.http.get<unknown>(`${this.apiUrl}/comptes/${id}`).pipe(map(toCompte));
  }

  createCompte(request: CompteCreation): Observable<Compte> {
    return this.http.post<unknown>(`${this.apiUrl}/comptes`, request).pipe(map(toCompte));
  }

  /** PATCH /api/admin/comptes/{id}/role */
  changerRoleCompte(id: number, role: Role): Observable<Compte> {
    return this.http.patch<unknown>(`${this.apiUrl}/comptes/${id}/role`, { role }).pipe(map(toCompte));
  }

  /** PATCH /api/admin/comptes/{id}/activer */
  activerCompte(id: number, actif: boolean): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/comptes/${id}/activer`, { actif });
  }

  deleteCompte(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/comptes/${id}`);
  }
}
