import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { StudentRow, personName } from '../student-labels';

const SUBJECT_TIP_MIN = 90;

/**
 * Carte d'un doctorant ou d'un mastérien. Toute la carte mène à la fiche publique.
 */
@Component({
  selector: 'app-student-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar],
  templateUrl: './student-card.html',
  styleUrl: './student-card.css',
})
export class StudentCard {
  readonly row = input.required<StudentRow>();

  private readonly router = inject(Router);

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
    this.router.navigate(this.row().link);
  }
}
