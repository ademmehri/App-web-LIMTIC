import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Subscription, catchError, of } from 'rxjs';

import { DocumentDto, SimilarDocument } from '../../../models/document.model';
import { DocumentService } from '../../../services/document.service';
import { DUPLICATE_DISTANCE } from '../document-format';

export const MAX_BYTES = 100 * 1024 * 1024;
export const MAX_FILES = 20;
const PARALLEL = 2;

export type UploadState = 'queued' | 'uploading' | 'done' | 'invalid' | 'error' | 'canceled';

export interface UploadItem {
  uid: number;
  file: File;
  state: UploadState;
  progress: number;
  error: string | null;
  /** Réessayer a un sens (erreur réseau ou serveur, annulation). */
  retryable: boolean;
  doc: DocumentDto | null;
  similar: SimilarDocument | null;
}

/**
 * File d'envoi des PDF : contrôles dans le navigateur (extension, signature `%PDF`, taille, nombre,
 * doublons du lot), deux envois en parallèle au plus. Service racine : les envois continuent
 * si l'on quitte l'écran.
 */
@Injectable({ providedIn: 'root' })
export class UploadStore {
  private readonly documents = inject(DocumentService);
  private seq = 0;
  private readonly subs = new Map<number, Subscription>();
  private readonly similarAsked = new Set<number>();

  readonly items = signal<UploadItem[]>([]);
  /** Dernier message pour la région `aria-live`. */
  readonly announce = signal('');
  readonly rejected = signal<string[]>([]);

  readonly pending = computed(() => this.items().filter(i => i.state === 'queued' || i.state === 'uploading').length);
  readonly sent = computed(() => this.items().filter(i => i.state === 'done').length);

  constructor() {
    effect(() => {
      const list = this.documents.documents();
      if (list) untracked(() => this.syncDocuments(list));
    });
  }

  async add(files: File[]): Promise<void> {
    const rejected: string[] = [];
    const room = MAX_FILES - this.pending();
    if (files.length > room) {
      rejected.push(`${files.length - Math.max(room, 0)} fichier(s) non ajouté(s) : ${MAX_FILES} fichiers au plus par lot.`);
      files = files.slice(0, Math.max(room, 0));
    }
    const fresh: UploadItem[] = [];
    for (const file of files) {
      const item: UploadItem = { uid: ++this.seq, file, state: 'queued', progress: 0, error: null, retryable: false, doc: null, similar: null };
      const known = [...this.items(), ...fresh].some(i => i.state !== 'canceled' && i.file.name === file.name && i.file.size === file.size);
      const problem = known ? 'Déjà dans la liste (même nom, même taille).' : await check(file);
      if (problem) Object.assign(item, { state: 'invalid', error: problem });
      fresh.push(item);
    }
    this.rejected.set(rejected);
    this.items.update(list => [...fresh, ...list]);
    const ok = fresh.filter(i => i.state === 'queued').length;
    this.announce.set(`${ok} fichier${ok > 1 ? 's' : ''} ajouté${ok > 1 ? 's' : ''} à la file${fresh.length > ok ? `, ${fresh.length - ok} refusé${fresh.length - ok > 1 ? 's' : ''}` : ''}.`);
    this.pump();
  }

  retry(uid: number): void {
    this.update(uid, { state: 'queued', progress: 0, error: null, retryable: false });
    this.pump();
  }

  remove(uid: number): void {
    this.subs.get(uid)?.unsubscribe();
    this.subs.delete(uid);
    this.items.update(list => list.filter(i => i.uid !== uid));
    this.pump();
  }

  cancelAll(): void {
    for (const [uid, sub] of this.subs) {
      sub.unsubscribe();
      this.update(uid, { state: 'canceled', error: 'Envoi annulé.', retryable: true, progress: 0 });
    }
    this.subs.clear();
    this.items.update(list => list.map(i => (i.state === 'queued' ? { ...i, state: 'canceled', error: 'Envoi annulé.', retryable: true } : i)));
    this.announce.set('Envois annulés.');
  }

  clearFinished(): void {
    this.items.update(list => list.filter(i => i.state === 'queued' || i.state === 'uploading'));
  }

  private pump(): void {
    const list = this.items();
    let running = list.filter(i => i.state === 'uploading').length;
    for (const item of [...list].reverse()) {
      if (running >= PARALLEL) break;
      if (item.state !== 'queued') continue;
      running++;
      this.start(item);
    }
  }

  private start(item: UploadItem): void {
    this.update(item.uid, { state: 'uploading', progress: 0 });
    let milestone = 0;
    const sub = this.documents.upload(item.file).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress) {
          const progress = event.total ? Math.min(99, Math.round((event.loaded / event.total) * 100)) : 0;
          this.update(item.uid, { progress });
          if (progress >= milestone + 25) {
            milestone = progress - (progress % 25);
            this.announce.set(`${item.file.name} : ${milestone} %`);
          }
        } else if (event.type === HttpEventType.Response && event.body) {
          this.update(item.uid, { state: 'done', progress: 100, doc: event.body });
          this.documents.patch(event.body);
          this.announce.set(`${item.file.name} envoyé, extraction en cours.`);
        }
      },
      error: (err: HttpErrorResponse) => {
        const [message, retryable] = errorOf(err);
        this.update(item.uid, { state: 'error', error: message, retryable });
        this.announce.set(`Échec de l’envoi de ${item.file.name} : ${message}`);
        this.subs.delete(item.uid);
        this.pump();
      },
      complete: () => {
        this.subs.delete(item.uid);
        this.pump();
      },
    });
    this.subs.set(item.uid, sub);
  }

  /** Statut à jour des documents envoyés ; recherche des doublons probables une fois l'extraction finie. */
  private syncDocuments(list: DocumentDto[]): void {
    const byId = new Map(list.map(d => [d.id, d]));
    this.items.update(items => items.map(i => (i.doc && byId.has(i.doc.id) && byId.get(i.doc.id) !== i.doc ? { ...i, doc: byId.get(i.doc.id)! } : i)));
    for (const item of this.items()) {
      const d = item.doc;
      if (!d || d.statut !== 'A_VERIFIER' || this.similarAsked.has(d.id)) continue;
      this.similarAsked.add(d.id);
      this.documents.similar(d.id).pipe(catchError(() => of([]))).subscribe(found => {
        const close = found.find(s => s.distance <= DUPLICATE_DISTANCE);
        if (close) this.update(item.uid, { similar: close });
      });
    }
  }

  private update(uid: number, changes: Partial<UploadItem>): void {
    this.items.update(list => list.map(i => (i.uid === uid ? { ...i, ...changes } : i)));
  }
}

async function check(file: File): Promise<string | null> {
  if (!file.name.toLowerCase().endsWith('.pdf')) return 'Ce n’est pas un PDF.';
  if (file.size > MAX_BYTES) return 'Fichier trop volumineux (100 Mo au plus).';
  if (file.size === 0) return 'Le fichier est vide.';
  try {
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    return String.fromCharCode(...head) === '%PDF-' ? null : 'Ce n’est pas un PDF (contenu non reconnu).';
  } catch {
    return 'Le fichier n’a pas pu être lu.';
  }
}

function errorOf(err: HttpErrorResponse): [string, boolean] {
  const backend = typeof err.error === 'object' && err.error ? (err.error as { message?: string }).message : null;
  if (err.status === 0) return ['Serveur injoignable. Vérifiez votre connexion.', true];
  if (err.status === 413) return ['Fichier trop volumineux.', false];
  if (err.status === 409) return ['Ce PDF est déjà dans la plateforme.', false];
  if (err.status === 401) return ['Session expirée : reconnectez-vous puis réessayez.', true];
  if (err.status === 403) return ['Vous n’avez pas les droits pour téléverser.', false];
  if (err.status === 400) return [backend || 'Fichier refusé par le serveur.', false];
  return ['Erreur du serveur.', true];
}
