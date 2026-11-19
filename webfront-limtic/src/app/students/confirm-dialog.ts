import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ModalDialog } from './modal-dialog';

/** Confirmation d'une action d'administration (archivage). */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog class="dialog dialog--small" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-text"
            (close)="closed.emit()" (cancel)="onCancel($event)" (click)="onDialogClick($event)">
      <div class="dialog__body">
        <h2 id="confirm-title" class="dialog__title">{{ heading() }}</h2>
        <p id="confirm-text" class="dialog__lead dialog__lead--confirm">{{ message() }}</p>
        @if (serverError()) { <ul class="errors" role="alert"><li>{{ serverError() }}</li></ul> }
        <div class="dialog__foot">
          <button type="button" class="btn" [disabled]="busy()" (click)="close()">Annuler</button>
          <button type="button" class="btn btn--danger" [disabled]="busy()" (click)="confirm.emit()">
            {{ busy() ? 'Enregistrement…' : confirmLabel() }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styleUrls: ['../publications/cite-dialog/cite-dialog.css', './student-dialog.css', './student-buttons.css'],
  styles: `
    .dialog--small { width: min(440px, calc(100vw - 32px)); }
    .dialog__lead--confirm { margin: 12px 0 20px; }
  `,
})
export class ConfirmDialog extends ModalDialog {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirmer');
  readonly confirm = output<void>();
}
