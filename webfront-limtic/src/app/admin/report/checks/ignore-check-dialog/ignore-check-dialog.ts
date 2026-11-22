import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { CheckResult } from '../../../../models/report.model';
import { CHECK_RULE, CheckCode } from '../../../../report/report-checks.config';
import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';

const MIN = 10;

/** Ignorer un avertissement : motif obligatoire (10 caractères au moins), conservé dans le journal d'audit. */
@Component({
  selector: 'app-ignore-check-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDialog],
  template: `
    <app-confirm-dialog [heading]="'Ignorer « ' + title() + ' »'" icon="eyeOff" tone="primary" confirmLabel="Ignorer l’avertissement" [busy]="busy()"
                        [message]="result().section + ' · ' + result().message + '. Le motif est enregistré dans le journal d’audit ; l’avertissement pourra être rétabli.'"
                        (confirm)="submit()" (cancel)="cancel.emit()">
      <div class="bo-field">
        <label for="ignore-motif">Motif <span class="bo-req" aria-hidden="true">*</span></label>
        <textarea id="ignore-motif" rows="4" maxlength="500" [value]="motif()" (input)="motif.set($any($event.target).value)"
                  [attr.aria-invalid]="tried() && !valid()" aria-describedby="ignore-hint"
                  placeholder="Ex. : deux articles distincts publiés sous le même titre dans deux revues."></textarea>
        <p class="bo-field__hint" id="ignore-hint">Pourquoi cet avertissement ne demande pas de correction.</p>
        @if (tried() && !valid()) { <p class="bo-field__error" role="alert">Indiquez un motif d’au moins {{ min }} caractères.</p> }
      </div>
    </app-confirm-dialog>
  `,
})
export class IgnoreCheckDialog {
  readonly result = input.required<CheckResult>();
  readonly busy = input(false);

  readonly confirm = output<string>();
  readonly cancel = output<void>();

  protected readonly min = MIN;
  protected readonly motif = signal('');
  protected readonly tried = signal(false);
  protected readonly valid = computed(() => this.motif().trim().length >= MIN);
  protected readonly title = computed(() => CHECK_RULE.get(this.result().code as CheckCode)!.titre);

  protected submit(): void {
    this.tried.set(true);
    if (this.valid()) this.confirm.emit(this.motif().trim());
  }
}
