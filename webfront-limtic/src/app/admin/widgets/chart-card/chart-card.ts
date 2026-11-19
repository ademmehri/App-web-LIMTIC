import {
  ChangeDetectionStrategy, Component, ElementRef, PLATFORM_ID, computed, effect, inject, input, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { Icon } from '../../../shared/icon/icon';
import { ChartBucket, ChartSeries } from '../chart.types';

const HEIGHT = 248;
const PAD = { top: 12, right: 8, bottom: 28, left: 36 };
const GAP = 2;
const TIP_W = 176;

interface Segment { key: string; tone: string; d: string }
interface Column {
  index: number;
  bucket: ChartBucket;
  x: number;
  band: number;
  barX: number;
  barW: number;
  total: number;
  top: number;
  segments: Segment[];
  showLabel: boolean;
  aria: string;
}

function niceStep(max: number): number {
  const raw = Math.max(max, 1) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

/** Barre dont seuls les coins supérieurs sont arrondis (ancrée sur la ligne de base). */
function topRounded(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** Carte « barres empilées » avec légende, infobulle au survol et au clavier, et vue tableau. */
@Component({
  selector: 'app-chart-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './chart-card.html',
  styleUrls: ['./chart-card.css', './chart-card-plot.css'],
})
export class ChartCard {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly plot = viewChild<ElementRef<HTMLElement>>('plot');

  readonly heading = input.required<string>();
  readonly subtitle = input('');
  readonly series = input.required<ChartSeries[]>();
  readonly buckets = input.required<ChartBucket[]>();
  readonly loading = input(false);
  readonly emptyText = input('Aucune donnée pour cette période.');
  readonly unit = input<[string, string]>(['publication', 'publications']);

  protected readonly asTable = signal(false);
  protected readonly hovered = signal<number | null>(null);
  protected readonly width = signal(640);
  protected readonly height = HEIGHT;
  protected readonly pad = PAD;

  protected readonly visibleSeries = computed(() =>
    this.series().filter(s => this.buckets().some(b => (b.values[s.key] ?? 0) > 0)));

  protected readonly isEmpty = computed(() => this.buckets().every(b => this.sum(b) === 0));

  protected readonly scale = computed(() => {
    const max = Math.max(0, ...this.buckets().map(b => this.sum(b)));
    const step = niceStep(max);
    const top = Math.max(step, Math.ceil(max / step) * step);
    const ticks: number[] = [];
    for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
    return { top, ticks };
  });

  protected readonly plotH = HEIGHT - PAD.top - PAD.bottom;

  protected readonly columns = computed<Column[]>(() => {
    const buckets = this.buckets();
    const { top } = this.scale();
    const plotW = this.width() - PAD.left - PAD.right;
    const band = buckets.length ? plotW / buckets.length : plotW;
    const barW = Math.max(6, Math.min(40, band * 0.56));
    const every = band < 30 ? Math.ceil(30 / band) : 1;
    const baseline = PAD.top + this.plotH;
    const series = this.visibleSeries();

    return buckets.map((bucket, index) => {
      const x = PAD.left + index * band;
      const barX = x + (band - barW) / 2;
      const parts = series.map(s => ({ s, v: bucket.values[s.key] ?? 0 })).filter(p => p.v > 0);
      let cursor = baseline;
      const segments: Segment[] = parts.map((p, i) => {
        const h = (p.v / top) * this.plotH;
        const isTop = i === parts.length - 1;
        const y = cursor - h;
        const drawH = Math.max(1, h - (isTop ? 0 : GAP));
        const d = isTop
          ? topRounded(barX, y, barW, drawH, 4)
          : `M${barX},${y + GAP}h${barW}v${drawH}h${-barW}Z`;
        cursor = y;
        return { key: p.s.key, tone: p.s.tone, d };
      });
      const total = this.sum(bucket);
      const detail = parts.map(p => `${p.v} ${p.s.label.toLowerCase()}`).join(', ');
      return {
        index, bucket, x, band, barX, barW, total, top: cursor, segments,
        showLabel: index % every === 0,
        aria: `${bucket.longLabel} : ${this.count(total)}${detail ? ` (${detail})` : ''}`,
      };
    });
  });

  protected readonly tip = computed(() => {
    const i = this.hovered();
    if (i === null) return null;
    const col = this.columns()[i];
    if (!col) return null;
    const rows = this.visibleSeries().map(s => ({ ...s, value: col.bucket.values[s.key] ?? 0 }));
    const h = 44 + rows.length * 20;
    const center = col.barX + col.barW / 2;
    const x = Math.min(Math.max(center - TIP_W / 2, 0), this.width() - TIP_W);
    const y = Math.max(0, Math.min(col.top - h - 8, HEIGHT - PAD.bottom - h));
    return { x, y, w: TIP_W, h, title: col.bucket.longLabel, total: col.total, rows };
  });

  constructor() {
    effect(onCleanup => {
      const el = this.plot()?.nativeElement;
      if (!this.isBrowser || !el || typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(entries => {
        const w = Math.round(entries[0].contentRect.width);
        if (w > 0) this.width.set(w);
      });
      ro.observe(el);
      onCleanup(() => ro.disconnect());
    });
  }

  protected yOf(v: number): number {
    return PAD.top + this.plotH - (v / this.scale().top) * this.plotH;
  }

  protected count(n: number): string {
    return `${n} ${n > 1 ? this.unit()[1] : this.unit()[0]}`;
  }

  protected value(b: ChartBucket, key: string): number {
    return b.values[key] || 0;
  }

  protected sum(b: ChartBucket): number {
    return Object.values(b.values).reduce((s, v) => s + v, 0);
  }
}
