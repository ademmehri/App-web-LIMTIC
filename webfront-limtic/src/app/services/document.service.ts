import { HttpClient, HttpEvent, HttpResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  DocumentDto, DocumentHistorique, DocumentMetadata, DocumentPage, SimilarDocument, VisibilityChoice,
} from '../models/document.model';
import { endpointMissing } from './api/api-helpers';

/**
 * Documents PDF du back-office (`/api/documents`, partie Brahim) : liste partagée par la page,
 * le menu (pastille « À vérifier ») et l'écran de vérification.
 */
@Injectable({ providedIn: 'root' })
export class DocumentService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/documents`;

  /** `null` tant que la liste n'est pas chargée. */
  readonly documents = signal<DocumentDto[] | null>(null);
  readonly failed = signal(false);
  readonly toReview = computed(() => (this.documents() ?? []).filter(d => d.statut === 'A_VERIFIER').length);
  readonly failures = computed(() => (this.documents() ?? []).filter(d => d.statut === 'ECHEC').length);

  /** `PUT /api/documents/{id}` n'existe pas encore : aucune fausse sauvegarde. */
  readonly metadataSaveAvailable = environment.documentsMetadataApi;
  readonly reprocessAvailable = environment.documentsReprocessApi;

  load(): Observable<DocumentDto[]> {
    return this.http.get<DocumentDto[]>(this.api).pipe(
      map(list => list ?? []),
      tap(list => { this.documents.set(list); this.failed.set(false); }),
      catchError(err => { this.failed.set(true); throw err; }),
    );
  }

  refresh(): void {
    this.load().pipe(catchError(() => of(null))).subscribe();
  }

  get(id: number): Observable<DocumentDto> {
    return this.http.get<DocumentDto>(`${this.api}/${id}`).pipe(tap(doc => this.patch(doc)));
  }

  history(id: number): Observable<DocumentHistorique[]> {
    return this.http.get<DocumentHistorique[]>(`${this.api}/${id}/historique`);
  }

  pages(id: number): Observable<DocumentPage[]> {
    return this.http.get<DocumentPage[]>(`${this.api}/${id}/pages`).pipe(
      map(list => [...(list ?? [])].sort((a, b) => a.numeroPage - b.numeroPage)),
    );
  }

  /** Contenu du PDF (JWT joint par l'intercepteur : jamais de lien direct affiché). */
  bytes(id: number): Observable<ArrayBuffer> {
    return this.http.get(`${this.api}/${id}/download`, { responseType: 'arraybuffer' });
  }

  download(id: number): Observable<{ blob: Blob; name: string }> {
    return this.http.get(`${this.api}/${id}/download`, { responseType: 'blob', observe: 'response' }).pipe(
      map((res: HttpResponse<Blob>) => ({ blob: res.body ?? new Blob(), name: fileNameOf(res) ?? `document-${id}.pdf` })),
    );
  }

  upload(file: File): Observable<HttpEvent<DocumentDto>> {
    const form = new FormData();
    form.append('fichier', file);
    return this.http.post<DocumentDto>(`${this.api}/upload`, form, { reportProgress: true, observe: 'events' });
  }

  publish(id: number): Observable<void> {
    return this.put(`${id}/publier`, null).pipe(tap(() => this.patchStatus(id, { statut: 'PUBLIE' })));
  }

  retire(id: number): Observable<void> {
    return this.put(`${id}/retirer`, null).pipe(tap(() => this.patchStatus(id, { statut: 'RETIRE' })));
  }

  setVisibility(id: number, choice: VisibilityChoice): Observable<void> {
    return this.put(`${id}/visibilite`, choice).pipe(tap(() => this.patchStatus(id, choice)));
  }

  attach(id: number, publicationId: number): Observable<void> {
    return this.put(`${id}/publication/${publicationId}`, null).pipe(tap(() => this.patchStatus(id, { publicationId })));
  }

  detach(id: number): Observable<void> {
    return this.http.delete(`${this.api}/${id}/publication`, { responseType: 'text' }).pipe(
      tap(() => this.patchStatus(id, { publicationId: null })),
      map(() => undefined),
    );
  }

  /** Documents proches (le back ne compare que les documents publiés et publics). */
  similar(id: number, limite = 3): Observable<SimilarDocument[]> {
    return this.http.get<SimilarDocument[]>(`${environment.apiUrl}/search/${id}/similar`, { params: { limite } });
  }

  saveMetadata(id: number, data: DocumentMetadata): Observable<DocumentDto> {
    if (!this.metadataSaveAvailable) return endpointMissing('PUT /api/documents/{id}');
    const body = { ...data, auteurs: data.auteurs.join('; '), motsCles: data.motsCles.join('; ') };
    return this.http.put<DocumentDto>(`${this.api}/${id}`, body).pipe(tap(doc => this.patch(doc)));
  }

  reprocess(id: number): Observable<void> {
    if (!this.reprocessAvailable) return endpointMissing('POST /api/documents/{id}/retraiter');
    return this.http.post(`${this.api}/${id}/retraiter`, null, { responseType: 'text' }).pipe(
      tap(() => this.patchStatus(id, { statut: 'TELEVERSE' })),
      map(() => undefined),
    );
  }

  /** DELETE /api/documents/{id} : fiche, pages, passages indexés et fichier (administration). */
  remove(id: number): Observable<void> {
    return this.http.delete(`${this.api}/${id}`).pipe(
      tap(() => this.documents.update(list => list?.filter(d => d.id !== id) ?? null)),
      map(() => undefined),
    );
  }

  /** Remplace (ou ajoute en tête) un document dans la liste partagée. */
  patch(doc: DocumentDto): void {
    this.documents.update(list => {
      if (!list) return list;
      return list.some(d => d.id === doc.id) ? list.map(d => (d.id === doc.id ? doc : d)) : [doc, ...list];
    });
  }

  private patchStatus(id: number, changes: Partial<DocumentDto>): void {
    this.documents.update(list => list?.map(d => (d.id === id ? { ...d, ...changes } : d)) ?? null);
  }

  private put(path: string, body: unknown): Observable<void> {
    return this.http.put(`${this.api}/${path}`, body, { responseType: 'text' }).pipe(map(() => undefined));
  }
}

function fileNameOf(res: HttpResponse<Blob>): string | null {
  const header = res.headers.get('Content-Disposition') ?? '';
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (star) return decodeURIComponent(star[1]);
  return /filename="?([^";]+)"?/i.exec(header)?.[1] ?? null;
}
