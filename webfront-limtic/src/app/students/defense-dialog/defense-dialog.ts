import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { DefenseInput } from '../../models/student.model';
import { MENTIONS, StudentRow } from '../student-labels';
import { ModalDialog } from '../modal-dialog';

/** « Marquer comme soutenu / diplômé » : date et mention de la soutenance. */
@Component({
  selector: 'app-defense-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './defense-dialog.html',
  styleUrls: ['../../publications/cite-dialog/cite-dialog.css', '../student-dialog.css', '../student-buttons.css'],
})
export class DefenseDialog extends ModalDialog {
  readonly row = input.required<StudentRow>();
  readonly confirm = output<DefenseInput>();

  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly date = signal(this.today);
  protected readonly mention = signal('');
  protected readonly submitted = signal(false);

  protected readonly isThesis = computed(() => this.row().type === 'doctorants');
  protected readonly mentions = computed(() => MENTIONS[this.row().type]);
  protected readonly minDate = computed(() => this.row().student.dateInscription);
  protected readonly dateError = computed(() => {
    const d = this.date();
    if (!d) return 'Indiquez la date de soutenance.';
    if (d < this.minDate()) return 'La date de soutenance précède la date d’inscription.';
    if (d > this.today) return 'La date de soutenance ne peut pas être dans le futur.';
    return null;
  });
  protected readonly errors = computed(() =>
    [this.dateError(), this.mention() ? null : 'Choisissez la mention.'].filter((e): e is string => !!e));

  protected submit(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    if (this.errors().length || this.busy()) return;
    this.confirm.emit({ dateSoutenance: this.date(), mention: this.mention() });
  }
}
