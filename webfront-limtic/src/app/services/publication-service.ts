import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, forkJoin, map, catchError, of } from 'rxjs';
import {
  PublicationResponse,
  PublicationRequest,
  DashboardStats,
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

  // ─── DASHBOARD STATS (calculées côté client depuis mesPublications) ──────────

  /**
   * Agrège les stats du dashboard en appelant mesPublications()
   * et en dérivant les métriques localement (en attendant un endpoint /stats dédié).
   */
  getDashboardStats(): Observable<DashboardStats> {
    return this.mesPublications().pipe(
      map((publications) => this.computeStats(publications)),
      catchError(() => of(this.emptyStats()))
    );
  }

  private computeStats(publications: PublicationResponse[]): DashboardStats {
    const publiees = publications.filter((p) => p.statut === 'PUBLIEE').length;
    const enAttente = publications.filter((p) => p.statut === 'EN_ATTENTE').length;
    const rejetees = publications.filter((p) => p.statut === 'REJETEE').length;

    // Domaines agrégés depuis motsCles (proxy tant que l'endpoint domaine n'est pas exposé)
    const domaineMap = new Map<string, number>();
    publications.forEach((p) =>
      p.motsCles.forEach((mc) => domaineMap.set(mc, (domaineMap.get(mc) ?? 0) + 1))
    );
    const publicationsParDomaine = Array.from(domaineMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([domaine, count]) => ({ domaine, count }));

    // Activité hebdo simulée (à remplacer par endpoint dédié)
    const jours = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    const activiteHebdo = jours.map((jour) => ({
      jour,
      count: Math.floor(Math.random() * 80) + 20,
    }));

    return {
      totalPublications: publications.length,
      publiees,
      enAttente,
      rejetees,
      totalCitations: 1847, // à connecter à un endpoint dédié
      indexH: 14,
      totalCollaborateurs: 37,
      totalInstitutions: 9,
      totalPays: 12,
      totalTelechargements: 4312,
      telechargementsMoisCourant: 312,
      tauxCitation: publiees > 0 ? Math.round((publiees / publications.length) * 100) : 0,
      publicationsParDomaine,
      activiteHebdo,
    };
  }

  private emptyStats(): DashboardStats {
    return {
      totalPublications: 0, publiees: 0, enAttente: 0, rejetees: 0,
      totalCitations: 0, indexH: 0, totalCollaborateurs: 0,
      totalInstitutions: 0, totalPays: 0, totalTelechargements: 0,
      telechargementsMoisCourant: 0, tauxCitation: 0,
      publicationsParDomaine: [],
      activiteHebdo: [],
    };
  }

resumerPdf(fichier: File): Observable<{ resume: string }> {
  const fd = new FormData();
  fd.append('fichier', fichier);
  return this.http.post<{ resume: string }>(`${environment.apiUrl}/ia/resumer-pdf`, fd);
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