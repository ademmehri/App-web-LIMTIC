import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';

const SUGGESTIONS = ['Pièce justificative manquante', 'Indexation à corriger', 'Doublon', 'Informations incomplètes', 'Hors de l’année du rapport'];

/**
 * Rejet d'une ou plusieurs lignes : motif obligatoire (motifs fréquents proposés), affiché à l'auteur avec
 * la ligne, qui retourne en brouillon ; une notification est prévue côté serveur.
 */
@Component({
  selector: 'app-reject-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDialog],
  template: `
    <app-confirm-dialog [heading]="count() > 1 ? 'Rejeter ' + count() + ' lignes ?' : 'Rejeter la ligne ?'" [message]="message()"
                        [confirmLabel]="count() > 1 ? 'Rejeter les ' + count() + ' lignes' : 'Rejeter'" icon="close" tone="danger" [busy]="busy()"
                        (confirm)="submit()" (cancel)="cancel.emit()">
      <div class="bo-field" [class.is-invalid]="error()">
        <label for="reject-reason">{{ count() > 1 ? 'Motif commun' : 'Motif du rejet' }}<span class="bo-req" aria-hidden="true">*</span></label>
        <div class="chips" role="group" aria-label="Motifs fréquents">
          @for (s of suggestions; track s) {
            <button type="button" class="chip" [attr.aria-pressed]="motif() === s" (click)="motif.set(s); error.set(false)">{{ s }}</button>
          }
        </div>
        <textarea id="reject-reason" rows="3" maxlength="400" required [value]="motif()" (input)="motif.set($any($event.target).value); error.set(false)"
                  [attr.aria-invalid]="error()" [attr.aria-describedby]="error() ? 'reject-reason-err' : 'reject-reason-hint'"></textarea>
        @if (error()) { <p class="bo-field__error" id="reject-reason-err" role="alert">Indiquez le motif : il est affiché à l’auteur de la saisie.</p> }
        @else { <p class="bo-field__hint" id="reject-reason-hint">L’auteur est prévenu ; le motif reste visible sur la ligne et dans le journal d’audit.</p> }
      </div>
    </app-confirm-dialog>
  `,
  styles: `
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip {
      height: 28px; padding: 0 10px; border: 1px solid var(--bo-line); border-radius: var(--radius-pill); background: var(--limtic-white);
      color: var(--limtic-text-muted); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer;
    }
    .chip:hover { border-color: #CDD4D3; color: var(--limtic-text); }
    .chip[aria-pressed='true'] { border-color: var(--limtic-danger); background: var(--bo-danger-soft); color: var(--limtic-danger); }
    .chip:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.3); }
  `,
})
export class RejectDialog {
  readonly message = input('La ligne retourne en brouillon chez son auteur, avec le motif ci-dessous.');
  readonly count = input(1);
  readonly busy = input(false);

  readonly confirm = output<string>();
  readonly cancel = output<void>();

  protected readonly suggestions = SUGGESTIONS;
  protected readonly motif = signal('');
  protected readonly error = signal(false);

  protected submit(): void {
    const m = this.motif().trim();
    if (!m) { this.error.set(true); return; }
    this.confirm.emit(m);
  }
}
