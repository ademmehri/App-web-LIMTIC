import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { ResponseStatus } from '../services/api/api-helpers';

/** Résultat de GET /api/search : l'extrait marque les termes trouvés par <b>…</b> (ts_headline). */
export interface DocumentHit {
  documentId: number;
  titre: string;
  annee: number | null;
  auteurs: string | null;
  extrait: string | null;
  /** Page du texte intégral (documents entièrement publics), sinon null. */
  numeroPage: number | null;
  score: number;
}

export interface DocumentSearch {
  requete: string;
  resultats: DocumentHit[];
  page: number;
  taille: number;
  total: number;
}

export interface DocumentTheme {
  theme: string;
  effectif: number;
}

/** GET /api/public/documents/{id} : document publié, public ou « résumé seul », embargo terminé. */
export interface PublicDocument {
  id: number;
  titre: string;
  auteurs: string | null;
  annee: number | null;
  doi: string | null;
  langue: string | null;
  resumeFr: string | null;
  resumeEn: string | null;
  motsCles: string | null;
  telechargeable: boolean;
  publicationId: number | null;
}

export interface SimilarHit {
  id: number;
  titre: string;
  annee: number | null;
}

/** Segment d'un extrait : texte brut, `mark` pour un terme trouvé (rendu sans innerHTML). */
export interface ExcerptPart {
  text: string;
  mark: boolean;
}

export function excerptParts(extrait: string | null): ExcerptPart[] {
  return (extrait ?? '').split(/<\/?b>/).map((text, i) => ({ text, mark: i % 2 === 1 })).filter(p => p.text);
}

/** « a; b , c » → [a, b, c] */
export function splitList(value: string | null): string[] {
  return (value ?? '').split(/[;,|]/).map(x => x.trim()).filter(Boolean);
}

/** Moteur de recherche documentaire public (partie 3) : documents publiés et visibles seulement. */
@Injectable({ providedIn: 'root' })
export class PublicDocumentsService {
  private readonly http = inject(HttpClient);
  private readonly status = inject(ResponseStatus);
  private readonly api = environment.apiUrl;

  search(q: string, page = 0, taille = 10): Observable<DocumentSearch> {
    return this.http.get<DocumentSearch>(`${this.api}/search`, { params: { q, page, taille } });
  }

  themes(): Observable<DocumentTheme[]> {
    return this.http.get<{ theme: string; effectif: number | string }[]>(`${this.api}/themes`).pipe(
      map(l => l.map(t => ({ theme: t.theme, effectif: Number(t.effectif) }))),
    );
  }

  get(id: number): Observable<PublicDocument> {
    return this.http.get<PublicDocument>(`${this.api}/public/documents/${id}`).pipe(this.status.markNotFound());
  }

  similar(id: number, limite = 5): Observable<SimilarHit[]> {
    return this.http.get<SimilarHit[]>(`${this.api}/search/${id}/similar`, { params: { limite } });
  }

  downloadUrl(id: number): string {
    return `${this.api}/documents/${id}/download`;
  }
}
