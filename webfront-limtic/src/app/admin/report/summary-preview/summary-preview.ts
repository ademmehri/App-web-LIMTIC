import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { ReportSummary } from '../../../models/report.model';
import { SUMMARY_RULES } from '../../../report/report-rules';
import { num } from '../report-format';

/** « Récapitulatif (calculé) » : principaux totaux du tableau récapitulatif, chacun avec sa règle de calcul. */
@Component({
  selector: 'app-summary-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './summary-preview.html',
  styleUrl: './summary-preview.css',
})
export class SummaryPreview {
  readonly summary = input<ReportSummary | null>(null);
  readonly error = input(false);
  readonly year = input.required<number>();
  readonly closed = input(false);

  protected readonly figures = computed(() => {
    const s = this.summary();
    return SUMMARY_RULES.map(r => ({ ...r, value: s ? num(s.valeurs[r.key]) : null, na: !!s && s.valeurs[r.key] === null }));
  });
}
