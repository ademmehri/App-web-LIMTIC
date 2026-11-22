import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { ReportSummary, SummaryKey } from '../../../../models/report.model';
import { SUMMARY_LINES } from '../../../../report/report-sections.config';
import { deltaOf } from '../../../../report/report-summary';

const KEYS: { key: SummaryKey; short: string }[] = [
  { key: 'publications', short: 'Publications' },
  { key: 'chapitres', short: 'Chapitres' },
  { key: 'theses', short: 'Thèses' },
  { key: 'masteres', short: 'Mastères' },
  { key: 'seminaires', short: 'Séminaires' },
  { key: 'conventions', short: 'Conventions' },
  { key: 'projets', short: 'Projets' },
];

const W = 680;
const H = 260;
const PAD = { top: 16, right: 8, bottom: 34, left: 34 };
const BAR = 18;
const GAP = 2;

/** Arrondi de 4 px en haut, base droite sur l'axe. */
function barPath(x: number, y: number, w: number, base: number): string {
  const h = base - y;
  if (h <= 0) return '';
  const r = Math.min(4, h, w / 2);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

function niceMax(v: number): number {
  if (v <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(v)));
  const m = Math.ceil(v / step);
  const nice = m <= 2 ? 2 : m <= 4 ? 4 : m <= 5 ? 5 : 10;
  return nice * step;
}

/** « Évolution » : barres groupées année précédente / année en cours, infobulle au survol et au clavier, vue tableau. */
@Component({
  selector: 'app-year-comparison-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './year-comparison-bars.html',
  styleUrl: './year-comparison-bars.css',
})
export class YearComparisonBars {
  readonly summary = input<ReportSummary | null>(null);
  readonly year = input.required<number>();

  protected readonly asTable = signal(false);
  protected readonly hovered = signal<SummaryKey | null>(null);
  protected readonly w = W;
  protected readonly h = H;
  protected readonly base = H - PAD.bottom;

  protected readonly rows = computed(() => {
    const s = this.summary();
    if (!s?.precedent) return [];
    return KEYS.map(k => {
      const line = SUMMARY_LINES.find(l => l.key === k.key)!;
      return { ...k, code: line.code, label: line.intitule, cur: s.valeurs[k.key], prev: s.precedent![k.key], delta: deltaOf(s.valeurs[k.key], s.precedent![k.key]) };
    });
  });

  protected readonly chart = computed(() => {
    const rows = this.rows();
    const max = niceMax(Math.max(1, ...rows.flatMap(r => [r.cur ?? 0, r.prev ?? 0])));
    const plotW = W - PAD.left - PAD.right;
    const slot = plotW / Math.max(1, rows.length);
    const y = (v: number) => this.base - (v / max) * (this.base - PAD.top);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => ({ v: Math.round(max * f), y: y(max * f) }));
    const groups = rows.map((r, i) => {
      const cx = PAD.left + slot * i + slot / 2;
      const x0 = cx - BAR - GAP / 2;
      const prevY = y(r.prev ?? 0);
      const curY = y(r.cur ?? 0);
      const top = Math.min(prevY, curY);
      const tipW = 150;
      const tipX = Math.min(W - tipW - 2, Math.max(2, cx - tipW / 2));
      return {
        ...r, cx, slotX: PAD.left + slot * i, slotW: slot,
        prevPath: barPath(x0, prevY, BAR, this.base), curPath: barPath(cx + GAP / 2, curY, BAR, this.base),
        tip: { x: tipX, y: Math.max(2, top - 64), w: tipW },
      };
    });
    return { ticks, groups, left: PAD.left, right: W - PAD.right };
  });
}
