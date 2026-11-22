import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';

/** Marquer une rubrique « Néant cette année » (ou retirer ce marquage) : confirmation, motif facultatif, journalisé. */
@Component({
  selector: 'app-nil-section-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDialog],
  template: `
    <app-confirm-dialog [heading]="remove() ? 'Retirer « Néant » pour ' + code() + ' ?' : 'Marquer ' + code() + ' « Néant cette année » ?'"
                        [message]="remove() ? 'La rubrique redevient à compléter : il faudra y ajouter des lignes.' : 'Le rapport indiquera « Néant » pour ' + title() + '. La rubrique compte comme complète.'"
                        [confirmLabel]="remove() ? 'Retirer « Néant »' : 'Marquer « Néant »'" tone="primary" icon="flag" [busy]="busy()"
                        (confirm)="confirm.emit(motif().trim() || null)" (cancel)="cancel.emit()">
      @if (!remove()) {
        <div class="bo-field">
          <label for="nil-motif">Motif <span class="opt">(facultatif)</span></label>
          <textarea id="nil-motif" rows="3" maxlength="300" [value]="motif()" (input)="motif.set($any($event.target).value)" aria-describedby="nil-hint"></textarea>
          <p class="bo-field__hint" id="nil-hint">Conservé dans le journal d’audit, par exemple « Aucun brevet déposé en {{ year() }} ».</p>
        </div>
      }
    </app-confirm-dialog>
  `,
  styles: `.opt { color: var(--limtic-text-muted); font-weight: 500; }`,
})
export class NilSectionDialog {
  readonly code = input.required<string>();
  readonly title = input.required<string>();
  readonly year = input.required<number>();
  /** La rubrique est déjà « Néant » : on retire le marquage. */
  readonly remove = input(false);
  readonly busy = input(false);

  readonly confirm = output<string | null>();
  readonly cancel = output<void>();

  protected readonly motif = signal('');
}
