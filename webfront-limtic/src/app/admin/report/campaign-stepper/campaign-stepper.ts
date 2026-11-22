import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ReportCampaign } from '../../../models/report.model';
import { CAMPAIGN_STEPS } from '../../../report/report-sections';
import { shortDay } from '../report-format';

/** Frise des étapes : Préparation → Saisie ouverte → Revue → Clôturée, avec la date de chaque jalon. */
@Component({
  selector: 'app-campaign-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <ol class="steps" aria-label="Étapes de la campagne">
      @for (s of steps(); track s.key; let i = $index) {
        <li class="step" [class.is-done]="s.done" [class.is-current]="s.current" [attr.aria-current]="s.current ? 'step' : null">
          <span class="step__dot" aria-hidden="true">
            @if (s.done) { <app-icon name="check" [size]="14" /> } @else { {{ i + 1 }} }
          </span>
          <span class="step__text">
            <span class="step__label">{{ s.label }}@if (s.done) {<span class="visually-hidden"> (terminée)</span>}@if (s.current) {<span class="visually-hidden"> (étape actuelle)</span>}</span>
            <span class="step__date">{{ s.date }}</span>
          </span>
        </li>
      }
    </ol>
  `,
  styleUrl: './campaign-stepper.css',
})
export class CampaignStepper {
  readonly campaign = input.required<ReportCampaign>();

  protected readonly steps = computed(() => {
    const c = this.campaign();
    const index = CAMPAIGN_STEPS.findIndex(s => s.key === c.statut);
    const dates = [
      c.ouverture ? `Ouverture le ${shortDay(c.ouverture)}` : 'Ouverture à fixer',
      c.finSaisie ? `Fin de saisie le ${shortDay(c.finSaisie)}` : 'Échéance à fixer',
      c.arreteBudget ? `Budget arrêté au ${shortDay(c.arreteBudget)}` : 'Arrêté du budget à fixer',
      c.cloture ? `Clôturée le ${shortDay(c.cloture)}` : 'Clôture à venir',
    ];
    return CAMPAIGN_STEPS.map((s, i) => ({
      ...s,
      date: dates[i],
      done: i < index || c.statut === 'CLOTUREE',
      current: i === index && c.statut !== 'CLOTUREE',
    }));
  });
}
