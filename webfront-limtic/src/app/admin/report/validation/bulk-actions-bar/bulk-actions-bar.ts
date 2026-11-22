import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';

/** Barre d'actions de la sélection : « Valider (n) », « Rejeter (n) », désélectionner. */
@Component({
  selector: 'app-bulk-actions-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="bar" role="region" aria-label="Actions sur la sélection">
      <p class="bar__count" aria-live="polite"><strong>{{ count() }}</strong> {{ count() > 1 ? 'lignes sélectionnées' : 'ligne sélectionnée' }}
        @if (blocked()) { <span class="bar__note">· {{ blocked() }} saisie{{ blocked() > 1 ? 's' : '' }} par vous, non validable{{ blocked() > 1 ? 's' : '' }}</span> }
      </p>
      <button type="button" class="bo-btn bo-btn--sm bo-btn--ghost" [disabled]="busy()" (click)="clear.emit()">Désélectionner</button>
      <button type="button" class="bo-btn bo-btn--sm reject" [disabled]="busy() || !rejectCount()" (click)="reject.emit()"><app-icon name="close" [size]="14" /> Rejeter ({{ rejectCount() }})</button>
      <button type="button" class="bo-btn bo-btn--sm bo-btn--primary" [disabled]="busy() || !validateCount()" (click)="validate.emit()"><app-icon name="check" [size]="14" /> Valider ({{ validateCount() }})</button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; padding: 8px 8px 8px 16px; border-radius: 12px; background: var(--limtic-dark); color: var(--limtic-white); }
    .bar__count { flex: 1; margin: 0; font-size: 13.5px; }
    .bar__note { color: rgb(var(--limtic-white-rgb) / 0.7); }
    .bar .bo-btn--ghost { color: var(--limtic-white); }
    .bar .bo-btn--ghost:hover { background: rgb(var(--limtic-white-rgb) / 0.1); }
    .reject { border-color: transparent; background: #FBE3E0; color: var(--limtic-danger); }
    .reject:hover { background: #F7D2CD; border-color: transparent; }
  `,
})
export class BulkActionsBar {
  readonly count = input.required<number>();
  readonly validateCount = input.required<number>();
  readonly rejectCount = input.required<number>();
  readonly blocked = input(0);
  readonly busy = input(false);

  readonly validate = output<void>();
  readonly reject = output<void>();
  readonly clear = output<void>();
}
