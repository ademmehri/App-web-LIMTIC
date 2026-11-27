import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { UploadFileRow } from '../upload-file-row/upload-file-row';
import { UploadStore } from './upload-store.service';

/** Liste des fichiers envoyés ou en attente, avec annonce de la progression. */
@Component({
  selector: 'app-upload-queue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UploadFileRow],
  template: `
    <p class="visually-hidden" aria-live="polite">{{ store.announce() }}</p>
    @for (msg of store.rejected(); track msg) { <p class="rejected" role="alert">{{ msg }}</p> }

    @if (store.items().length) {
      <div class="head">
        <h3>{{ summary() }}</h3>
        <div class="head__actions">
          @if (finished()) {
            <button type="button" class="bo-btn bo-btn--sm bo-btn--ghost" (click)="store.clearFinished()">Effacer les terminés</button>
          }
          @if (store.pending()) {
            <button type="button" class="bo-btn bo-btn--sm" (click)="store.cancelAll()">Tout annuler</button>
          }
        </div>
      </div>
      <ul class="list" role="list">
        @for (item of store.items(); track item.uid) {
          <li><app-upload-file-row [item]="item" (retry)="store.retry(item.uid)" (remove)="store.remove(item.uid)" /></li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: grid; gap: 12px; }
    .rejected { margin: 0; padding: 10px 14px; border-radius: 12px; background: var(--bo-danger-soft); color: var(--limtic-danger); font-size: 13.5px; }
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
    .head h3 { margin: 0; font-size: 14px; font-weight: 650; }
    .head__actions { display: flex; gap: 6px; }
    .list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
  `,
})
export class UploadQueue {
  protected readonly store = inject(UploadStore);

  protected readonly finished = computed(() => this.store.items().length > this.store.pending());
  protected readonly summary = computed(() => {
    const total = this.store.items().length;
    const pending = this.store.pending();
    const sent = this.store.sent();
    const parts = [`${total} fichier${total > 1 ? 's' : ''}`];
    if (pending) parts.push(`${pending} en cours`);
    if (sent) parts.push(`${sent} envoyé${sent > 1 ? 's' : ''}`);
    return parts.join(' · ');
  });
}
