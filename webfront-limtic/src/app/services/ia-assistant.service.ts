import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, catchError, map, of, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { ChercheurListeDto, toResearcherSummary } from './api/members.api';
import { ResearcherSummary } from '../models/researcher.model';

/** Point 1 : métadonnées proposées pour un document (rien n'est enregistré). */
export interface DocumentProposal {
  titre: string | null;
  auteurs: string[];
  annee: number | null;
  doi: string | null;
  langue: 'FR' | 'EN' | null;
  resumeFr: string | null;
  resumeEn: string | null;
  motsCles: string[];
}

/** Point 3 : chercheur dont les publications sont proches de la question. */
export interface Expert {
  chercheur: ResearcherSummary;
  score: number;
  publications: { id: number; titre: string; annee: number | null }[];
}
interface ExpertDto { chercheur: ChercheurListeDto; score: number; publications: Expert['publications'] }

/** Point 4 : premier jet du bilan, chiffres repris du récapitulatif. */
export interface BilanDraft {
  texte: string;
  chiffres: { indicateur: string; intitule: string; valeur: number }[];
  alertes: string[];
}

/** Point 5 : référence bibliographique décomposée. */
export interface ReferenceProposal {
  type: string | null;
  titre: string | null;
  auteurs: { prenom: string; nom: string }[];
  annee: number | null;
  revue: string | null;
  conference: string | null;
  ouvrage: string | null;
  editeur: string | null;
  volume: string | null;
  numero: string | null;
  pages: string | null;
  doi: string | null;
  isbn: string | null;
}
export interface SimilarPublication { id: number; titre: string; annee: number | null; similarite: number }
export interface NewsDraft { titre: string; resume: string; contenu: string }
export interface ContactAnalysis { categorie: 'PARTENARIAT' | 'CANDIDATURE' | 'PRESSE' | 'INFORMATION' | 'SPAM' | 'AUTRE'; resume: string; reponse: string }

/** Point 6 : réponse de l'assistant public, avec ses sources numérotées. */
export interface AssistantAnswer {
  reponse: string;
  trouve: boolean;
  sources: { numero: number; type: 'PUBLICATION' | 'DOCUMENT'; id: number; titre: string; page: number | null }[];
}

/**
 * Aides de l'IA locale (Ollama). L'IA propose, une personne vérifie : rien n'est publié par ces appels.
 * IA arrêtée → 503 avec un message lisible (affiché par `httpErrorMessage`).
 */
@Injectable({ providedIn: 'root' })
export class IaAssistant {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/ia`;

  /** `null` tant que l'état n'est pas connu ; les boutons d'IA restent actifs dans ce cas. */
  readonly available = signal<boolean | null>(null);

  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private checking = false;
  private retry: ReturnType<typeof setTimeout> | null = null;

  /**
   * Vérifie si l'IA répond (le serveur met la réponse en cache 30 s). Seul « disponible: false » grise les
   * boutons ; une erreur de l'appel lui-même (réseau, 429) laisse l'état inconnu, donc les boutons actifs.
   * Tant que l'IA est indisponible, l'état est revérifié toutes les 30 s : les boutons se réactivent seuls.
   */
  check(): void {
    if (this.checking) return;
    this.checking = true;
    this.http.get<{ disponible: boolean }>(`${this.api}/statut`).pipe(
      map(r => r.disponible),
      catchError(() => of(null)),
    ).subscribe(ok => {
      this.checking = false;
      if (ok !== null || this.available() !== false) this.available.set(ok);
      if (this.retry) { clearTimeout(this.retry); this.retry = null; }
      if (this.available() === false && this.browser) this.retry = setTimeout(() => { this.retry = null; this.check(); }, 30_000);
    });
  }

  private track<T>(call: Observable<T>): Observable<T> {
    return call.pipe(tap({
      next: () => this.available.set(true),
      error: (e: { status?: number }) => { if (e?.status === 503) this.available.set(false); },
    }));
  }

  documentMetadata(id: number): Observable<DocumentProposal> {
    return this.track(this.http.post<DocumentProposal>(`${this.api}/documents/${id}/metadonnees`, {}));
  }

  translate(texte: string, langue: 'FR' | 'EN'): Observable<string> {
    return this.track(this.http.post<{ texte: string }>(`${this.api}/traduire`, { texte, langue }).pipe(map(r => r.texte)));
  }

  experts(q: string): Observable<Expert[]> {
    return this.track(this.http.get<ExpertDto[]>(`${this.api}/experts`, { params: { q } })).pipe(
      map(list => list.map(e => ({ ...e, chercheur: toResearcherSummary(e.chercheur) }))),
    );
  }

  bilan(annee: number): Observable<BilanDraft> {
    return this.track(this.http.post<BilanDraft>(`${this.api}/rapport/${annee}/bilan`, {}));
  }

  reference(texte: string): Observable<ReferenceProposal> {
    return this.track(this.http.post<ReferenceProposal>(`${this.api}/publications/reference`, { texte }));
  }

  suggestAxes(titre: string, resume: string): Observable<{ id: number; nom: string }[]> {
    return this.track(this.http.post<{ axes: { id: number; nom: string }[] }>(`${this.api}/publications/axes`, { titre, resume }))
      .pipe(map(r => r.axes));
  }

  similarPublications(titre: string, resume: string, exclure: number | null): Observable<SimilarPublication[]> {
    return this.track(this.http.post<SimilarPublication[]>(`${this.api}/publications/proches`, { titre, resume, exclure }));
  }

  newsDraft(source: 'PUBLICATION' | 'EVENEMENT', id: number): Observable<NewsDraft> {
    return this.track(this.http.post<NewsDraft>(`${this.api}/actualites/brouillon`, { source, id }));
  }

  analyseContact(id: number): Observable<ContactAnalysis> {
    return this.track(this.http.post<ContactAnalysis>(`${this.api}/contact/${id}/analyse`, {}));
  }

  ask(question: string): Observable<AssistantAnswer> {
    return this.track(this.http.post<AssistantAnswer>(`${this.api}/assistant`, { question }));
  }
}
