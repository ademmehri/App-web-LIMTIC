import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StudentProfile } from '../../../models/student.model';
import { ringState } from '../profile-labels';

/**
 * Anneau de progression. L'arc utilise pathLength="100" : la valeur se lit
 * directement en pourcentage, sans style calculé.
 */
@Component({
  selector: 'app-progress-ring-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'limtic-card', role: 'region', 'aria-labelledby': 'progress-title' },
  template: `
    @let r = ring();
    <h2 class="limtic-card__title" id="progress-title">{{ r.title }}</h2>
    <p class="limtic-card__sub">{{ r.title === 'Durée écoulée' ? 'Depuis la première inscription' : r.title === 'Avancement' ? 'Déclaré par l’encadrement' : 'Parcours terminé' }}</p>
    <div class="ring" role="img" [attr.aria-label]="r.label">
      <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
        <circle class="ring__track" cx="60" cy="60" r="52" />
        <circle class="ring__value" [class.ring__value--late]="r.overdue" cx="60" cy="60" r="52" pathLength="100"
                stroke-dasharray="100" [attr.stroke-dashoffset]="100 - r.value" transform="rotate(-90 60 60)" />
      </svg>
      <span class="ring__center" aria-hidden="true">
        <span class="ring__eyebrow">{{ r.eyebrow }}</span>
        <span class="ring__value-text">{{ r.center }}</span>
      </span>
    </div>
    <p class="caption" [class.caption--late]="r.overdue">{{ r.caption }}</p>
  `,
  styleUrl: './progress-ring-card.css',
})
export class ProgressRingCard {
  readonly profile = input.required<StudentProfile>();
  readonly today = input(new Date());
  protected readonly ring = computed(() => ringState(this.profile(), this.today()));
}
