import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { LabMilestone } from '../../models/lab.model';

/** Dates clés de l'histoire : frise horizontale (verticale sur mobile), dans l'ordre chronologique. */
@Component({
  selector: 'app-history-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="frise" aria-label="Dates clés">
      @for (m of milestones(); track $index) {
        <li class="step">
          <span class="dot" aria-hidden="true"></span>
          <span class="year">{{ m.annee }}</span>
          <span class="label">{{ m.libelle }}</span>
        </li>
      }
    </ol>
  `,
  styles: `
    :host { display: block; margin-top: 32px; }
    .frise { position: relative; display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: 16px; margin: 0; padding: 0; list-style: none; }
    .frise::before { content: ''; position: absolute; top: 7px; right: 0; left: 0; height: 2px; border-radius: 1px; background: rgb(var(--limtic-green-rgb) / 0.25); }
    .step { position: relative; display: flex; flex-direction: column; gap: 4px; padding-top: 28px; }
    .dot { position: absolute; top: 0; left: 0; width: 16px; height: 16px; border: 3px solid var(--limtic-white); border-radius: 50%; background: var(--limtic-green); box-shadow: 0 0 0 1.5px rgb(var(--limtic-green-rgb) / 0.4); }
    .year { color: var(--limtic-green-ink); font-size: 1.125rem; font-weight: 700; font-variant-numeric: tabular-nums; }
    .label { color: var(--limtic-text-muted); font-size: 0.875rem; line-height: 1.45; }
    @media (max-width: 639px) {
      .frise { grid-auto-flow: row; gap: 20px; padding-left: 28px; }
      .frise::before { top: 4px; bottom: 4px; left: 7px; width: 2px; height: auto; }
      .step { padding-top: 0; }
      .dot { top: 3px; left: -28px; }
    }
  `,
})
export class HistoryTimeline {
  readonly milestones = input.required<LabMilestone[]>();
}
