import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { CinMask } from '../cin-mask/cin-mask';
import { StudentAction, StudentActions } from '../student-actions/student-actions';
import { StudentRow, VALIDATION_LABEL, personName } from '../student-labels';

const SUBJECT_TIP_MIN = 90;

/**
 * Carte d'un doctorant ou d'un mastérien. Toute la carte mène à la fiche
 * publique ; en mode administration, elle ouvre la modification.
 */
@Component({
  selector: 'app-student-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar, CinMask, StudentActions],
  templateUrl: './student-card.html',
  styleUrl: './student-card.css',
})
export class StudentCard {
  readonly row = input.required<StudentRow>();
  readonly mode = input<'public' | 'admin'>('public');
  readonly action = output<StudentAction>();

  private readonly router = inject(Router);

  protected readonly validationLabel = VALIDATION_LABEL;
  protected readonly personName = personName;
  protected readonly subjectTip = computed(() => {
    const s = this.row().student.sujet;
    return s.length > SUBJECT_TIP_MIN ? s : null;
  });
  protected readonly coNames = computed(() => this.row().coEncadrants.map(personName).join(', '));
  protected readonly coLabel = computed(() => {
    const n = this.row().coEncadrants.length;
    return `+ ${n > 1 ? `${n} co-encadrants` : 'co-encadrant'}`;
  });

  /** Clic n'importe où sur la carte, sauf sur un lien ou un bouton intérieur. */
  protected onCardClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('a, button') || document.getSelection()?.toString()) return;
    if (this.mode() === 'admin') this.action.emit('edit');
    else this.router.navigate(this.row().link);
  }
}
