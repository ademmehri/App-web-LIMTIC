import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { DocumentStatut } from '../../../models/document.model';
import { STATUS_META, isProcessing } from '../document-format';

/** Pastille de statut d'un document ; le point pulse tant que l'extraction tourne. */
@Component({
  selector: 'app-document-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="bo-pill" [class]="'bo-pill--' + meta().tone" [class.is-live]="live()">{{ meta().label }}</span>`,
  styles: `
    :host { display: inline-flex; }
    .is-live { position: relative; }
    .is-live::before { animation: doc-pulse 1.4s ease-in-out infinite; }
    @keyframes doc-pulse {
      0%, 100% { box-shadow: 0 0 0 0 rgb(var(--limtic-teal-rgb) / 0.45); }
      50% { box-shadow: 0 0 0 4px rgb(var(--limtic-teal-rgb) / 0); }
    }
    @media (prefers-reduced-motion: reduce) { .is-live::before { animation: none; } }
  `,
})
export class DocumentStatus {
  readonly status = input.required<DocumentStatut>();

  protected readonly meta = computed(() => STATUS_META[this.status()]);
  protected readonly live = computed(() => isProcessing({ statut: this.status() }));
}
