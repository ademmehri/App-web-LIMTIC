import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ReportSummary, SummaryKey } from '../../../models/report.model';
import { SUMMARY_RULES } from '../../../report/report-rules';
import { num } from '../report-format';

const KEYS: SummaryKey[] = ['corpsA', 'corpsB', 'doctorants', 'publications', 'theses', 'masteres', 'seminaires', 'projets'];

/** Comparaison avec l'année précédente : valeurs N-1 et N, barres appariées et écart, sans interprétation. */
@Component({
  selector: 'app-year-comparison',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './year-comparison.html',
  styleUrls: ['./year-comparison.css', '../report-bars.css'],
})
export class YearComparison {
  readonly summary = input<ReportSummary | null>(null);
  readonly error = input(false);
  readonly year = input.required<number>();
  readonly closed = input(false);

  protected readonly rows = computed(() => {
    const s = this.summary();
    if (!s?.precedent) return [];
    return KEYS.map(k => {
      const cur = s.valeurs[k];
      const prev = s.precedent![k];
      const max = Math.max(cur ?? 0, prev ?? 0, 1);
      const delta = cur !== null && prev !== null ? cur - prev : null;
      return {
        key: k,
        label: SUMMARY_RULES.find(r => r.key === k)!.label,
        cur: num(cur), prev: num(prev),
        wCur: cur === null ? 0 : Math.round((cur / max) * 100),
        wPrev: prev === null ? 0 : Math.round((prev / max) * 100),
        delta: delta === null ? '—' : delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : '=',
        sign: delta === null || delta === 0 ? 'zero' : delta > 0 ? 'up' : 'down',
      };
    });
  });
}
