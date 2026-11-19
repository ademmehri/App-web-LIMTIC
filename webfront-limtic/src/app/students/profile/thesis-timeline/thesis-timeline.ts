import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { formatDate } from '../../../researchers/researcher-labels';
import { StepStatus, StudentStep } from '../../../models/student.model';
import { STEP_TAG } from '../profile-labels';

const STATUS_TEXT: Record<StepStatus, string> = {
  TERMINEE: 'Étape terminée',
  EN_COURS: 'Étape en cours',
  A_VENIR: 'Étape à venir',
};

/** Parcours de la thèse ou du mémoire : seules les étapes renseignées sont reçues et affichées. */
@Component({
  selector: 'app-thesis-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  host: { class: 'limtic-card', role: 'region', 'aria-labelledby': 'timeline-title' },
  templateUrl: './thesis-timeline.html',
  styleUrl: './thesis-timeline.css',
})
export class ThesisTimeline {
  readonly steps = input.required<StudentStep[]>();
  readonly isThesis = input(true);

  private readonly router = inject(Router);
  protected readonly tags = STEP_TAG;
  protected readonly statusText = STATUS_TEXT;
  protected readonly datePrefix: Record<StepStatus, string> = { TERMINEE: '', EN_COURS: 'Depuis le ', A_VENIR: 'Prévue le ' };
  protected readonly formatDate = formatDate;

  /** Lien interne (« /publications?q=… ») converti pour le routeur. */
  protected internal(url: string) {
    return this.router.parseUrl(url);
  }
}
