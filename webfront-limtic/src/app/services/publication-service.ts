import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  PublicationResponse,
  PublicationRequest,
} from '../models/publication.model';
export interface AnalysePdfResult {
  resume: string;
  motsCles: string[];
}
// ── DTOs ─────────────────────────────────────────────────────
export interface AnalyseResponse {
  motsCles:        string[];
  recommandations: string[];
  classification:  string;
  resume:          string;
}
 
export interface ClassificationResponse {
  categorie:   string;
  explication: string;
}
 
export interface SemanticSearchResult {
  id:      number;
  titre:   string;
  score:   number;
  extrait: string;
}
 
export interface SemanticSearchResponse {
  resultats: SemanticSearchResult[];
}
 
export interface ResumerResponse {
  resume: string;
}
 
@Injectable({
  providedIn: 'root',
})
export class PublicationService {
  private readonly BASE_URL = `${environment.apiUrl}/publications`;
private base = `${environment.apiUrl}/ia`;
  constructor(private http: HttpClient) {}

  // ─── PUBLIC ENDPOINTS ───────────────────────────────────────────────────────

  /** GET /api/publications — toutes les publications PUBLIEE */
  listerPubliees(): Observable<PublicationResponse[]> {
    return this.http.get<PublicationResponse[]>(this.BASE_URL);
  }

  /** GET /api/publications/{id} */
  consulter(id: number): Observable<PublicationResponse> {
    return this.http.get<PublicationResponse>(`${this.BASE_URL}/${id}`);
  }

  /** GET /api/publications/recherche?motCle=xxx */
  rechercherParMotCle(motCle: string): Observable<PublicationResponse[]> {
    const params = new HttpParams().set('motCle', motCle);
    return this.http.get<PublicationResponse[]>(`${this.BASE_URL}/recherche`, { params });
  }

  /** GET /api/publications/recherche/annee?annee=2024 */
  rechercherParAnnee(annee: number): Observable<PublicationResponse[]> {
    const params = new HttpParams().set('annee', annee.toString());
    return this.http.get<PublicationResponse[]>(`${this.BASE_URL}/recherche/annee`, { params });
  }

  /** GET /api/publications/{id}/pdf — retourne l'URL de téléchargement */
  getPdfUrl(id: number): string {
    return `${this.BASE_URL}/${id}/pdf`;
  }

  // ─── AUTHENTICATED USER ENDPOINTS ───────────────────────────────────────────

  /** POST /api/publications — soumettre (multipart/form-data) */
  soumettre(request: PublicationRequest, fichierPdf?: File): Observable<PublicationResponse> {
    const formData = new FormData();
    formData.append('titre', request.titre);
    formData.append('resume', request.resume);
    formData.append('anneePublication', request.anneePublication.toString());
    request.motsCles.forEach((mc) => formData.append('motsCles', mc));
    if (request.doi) formData.append('doi', request.doi);
    if (fichierPdf) formData.append('fichierPdf', fichierPdf);
    return this.http.post<PublicationResponse>(this.BASE_URL, formData);
  }

  /** GET /api/publications/mes-publications */
  mesPublications(): Observable<PublicationResponse[]> {
    return this.http.get<PublicationResponse[]>(`${this.BASE_URL}/mes-publications`);
  }

  /** PUT /api/publications/{id} — modifier */
  modifier(
    id: number,
    request: PublicationRequest,
    fichierPdf?: File
  ): Observable<PublicationResponse> {
    const formData = new FormData();
    formData.append('titre', request.titre);
    formData.append('resume', request.resume);
    formData.append('anneePublication', request.anneePublication.toString());
    request.motsCles.forEach((mc) => formData.append('motsCles', mc));
    if (request.doi) formData.append('doi', request.doi);
    if (fichierPdf) formData.append('fichierPdf', fichierPdf);
    return this.http.put<PublicationResponse>(`${this.BASE_URL}/${id}`, formData);
  }

  /** DELETE /api/publications/{id} */
  supprimer(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.BASE_URL}/${id}`);
  }

/** Résumé du PDF : celui de l'auteur quand l'article en a un (`resumeAuteur`), avec ses mots-clés. */
resumerPdf(fichier: File): Observable<{ resume: string; motsCles?: string[] | null; resumeAuteur?: boolean }> {
  const fd = new FormData();
  fd.append('fichier', fichier);
  return this.http.post<{ resume: string; motsCles?: string[] | null; resumeAuteur?: boolean }>(`${environment.apiUrl}/ia/resumer-pdf`, fd);
}

extraireMotsCles(texte: string): Observable<string[]> {
  return this.http.post<string[]>(`${environment.apiUrl}/ia/mots-cles`, { texte });
}
  /** Analyse complète : mots-clés + classification + résumé + recommandations */
  analyser(texte: string): Observable<AnalyseResponse> {
    return this.http.post<AnalyseResponse>(`${this.base}/analyser`, { texte });
  }
 
  /** Classification du domaine scientifique */
  classifier(texte: string): Observable<ClassificationResponse> {
    return this.http.post<ClassificationResponse>(`${this.base}/classifier`, { texte });
  }
  /** Résumé depuis l'ID d'une publication existante */
  resumerParId(publicationId: number): Observable<ResumerResponse> {
    return this.http.post<ResumerResponse>(
      `${this.base}/resumer`,
      null,
      { params: { publicationId: publicationId.toString() } }
    );
  }
 
  /** Recherche sémantique intelligente */
  rechercheSemantique(q: string): Observable<SemanticSearchResponse> {
    return this.http.get<SemanticSearchResponse>(`${this.base}/recherche`, { params: { q } });
  }

}