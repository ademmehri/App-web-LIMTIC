import { Injectable, inject } from '@angular/core';
import { Observable, catchError, concatMap, from, map, of, switchMap, tap, toArray } from 'rxjs';

import { DocumentDto, VisibilityChoice } from '../../models/document.model';
import { DocumentService } from '../../services/document.service';
import { ToastService, httpErrorMessage } from '../../shared/toast/toast.service';
import { downloadBlob } from '../ui/csv';
import { displayTitle, missingFields } from './document-format';

export interface BatchResult {
  done: number;
  skipped: number;
  failed: number;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Actions sur un ou plusieurs documents (liste, tableau, vérification), avec leurs messages. */
@Injectable({ providedIn: 'root' })
export class DocumentOps {
  private readonly documents = inject(DocumentService);
  private readonly toast = inject(ToastService);

  download(d: DocumentDto): void {
    this.documents.download(d.id).subscribe({
      next: ({ blob, name }) => downloadBlob(blob, name),
      error: err => this.toast.error(httpErrorMessage(err, 'Le téléchargement a échoué.')),
    });
  }

  /** Publiable : à vérifier et métadonnées obligatoires présentes. */
  canPublish(d: DocumentDto): boolean {
    return d.statut === 'A_VERIFIER' && !missingFields(d).length;
  }

  publish(list: DocumentDto[], choice: VisibilityChoice): Observable<BatchResult> {
    const ready = list.filter(d => this.canPublish(d));
    return this.batch(ready, d => this.documents.setVisibility(d.id, choice).pipe(switchMap(() => this.documents.publish(d.id)))).pipe(
      map(r => ({ ...r, skipped: list.length - ready.length })),
      tap(r => this.report(r, list, 'publié', 'publiés', 'La publication a échoué.')),
    );
  }

  retire(list: DocumentDto[]): Observable<BatchResult> {
    const ready = list.filter(d => d.statut !== 'RETIRE');
    return this.batch(ready, d => this.documents.retire(d.id)).pipe(
      map(r => ({ ...r, skipped: list.length - ready.length })),
      tap(r => this.report(r, list, 'retiré', 'retirés', 'Le retrait a échoué.')),
    );
  }

  /** Suppression définitive (administration et direction). */
  remove(list: DocumentDto[]): Observable<BatchResult> {
    return this.batch(list, d => this.documents.remove(d.id)).pipe(
      tap(r => this.report(r, list, 'supprimé', 'supprimés', 'La suppression a échoué.')),
    );
  }

  setVisibility(list: DocumentDto[], choice: VisibilityChoice): Observable<BatchResult> {
    return this.batch(list, d => this.documents.setVisibility(d.id, choice)).pipe(
      tap(r => {
        if (r.done && list.length === 1) this.toast.success('Visibilité enregistrée.');
        else this.report(r, list, 'mis à jour', 'mis à jour', 'La visibilité n’a pas pu être enregistrée.');
      }),
    );
  }

  private batch(list: DocumentDto[], run: (d: DocumentDto) => Observable<void>): Observable<BatchResult> {
    let lastError: unknown = null;
    return from(list).pipe(
      concatMap(d => run(d).pipe(map(() => true), catchError(err => { lastError = err; return of(false); }))),
      toArray(),
      map(results => ({ done: results.filter(Boolean).length, failed: results.filter(r => !r).length, skipped: 0 })),
      tap(r => { if (r.failed && list.length === 1) this.toast.error(httpErrorMessage(lastError, 'L’opération a échoué.')); }),
    );
  }

  private report(r: BatchResult, list: DocumentDto[], one: string, many: string, failure: string): void {
    if (list.length === 1) {
      if (r.done) this.toast.success(`« ${displayTitle(list[0])} » est ${one}.`);
      else if (r.skipped) this.toast.info('Ce document ne peut pas être traité dans son état actuel.');
      return;
    }
    const parts: string[] = [];
    if (r.done) parts.push(plural(r.done, `document ${one}`, `documents ${many}`));
    if (r.skipped) parts.push(plural(r.skipped, 'ignoré (statut ou métadonnées)', 'ignorés (statut ou métadonnées)'));
    if (r.failed) parts.push(plural(r.failed, 'en échec', 'en échec'));
    const message = parts.join(', ') + '.';
    if (r.failed && !r.done) this.toast.error(`${failure} ${message}`);
    else if (r.done) this.toast.success(message.charAt(0).toUpperCase() + message.slice(1));
    else this.toast.info(message.charAt(0).toUpperCase() + message.slice(1));
  }
}
