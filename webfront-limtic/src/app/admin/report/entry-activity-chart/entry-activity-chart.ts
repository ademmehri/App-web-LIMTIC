import {
  ChangeDetectionStrategy, Component, ElementRef, PLATFORM_ID, computed, effect, inject, input, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { Icon } from '../../../shared/icon/icon';
import { ActivityWeek } from '../../../models/report.model';
import { dayMonth } from '../report-format';

const HEIGHT = 232;
const PAD = { top: 16, right: 16, bottom: 30, left: 36 };
const TIP_W = 196;
let seq = 0;

function niceStep(max: number): number {
  const raw = Math.max(max, 1) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

/**
 * « Activité de saisie » : lignes créées et validées par semaine depuis l'ouverture de la campagne,
 * aire très claire sous la courbe des saisies, repère de l'échéance, infobulle (souris et clavier)
 * et vue tableau.
 */
@Component({
  selector: 'app-entry-activity-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './entry-activity-chart.html',
  styleUrls: ['./entry-activity-chart.css', './entry-activity-plot.css'],
})
export class EntryActivityChart {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly plot = viewChild<ElementRef<HTMLElement>>('plot');

  protected readonly id = `activity-chart-${++seq}`;

  readonly weeks = input<ActivityWeek[] | null>(null);
  readonly heading = input('Activité de saisie');
  readonly subtitle = input('Lignes saisies et validées par semaine depuis l’ouverture de la campagne.');
  /** Intégré à une autre carte : sans bordure ni ombre. */
  readonly plain = input(false);
  readonly error = input(false);
  /** Fin de la saisie (AAAA-MM-JJ) : repère vertical. */
  readonly deadline = input<string | null>(null);

  protected readonly asTable = signal(false);
  protected readonly hovered = signal<number | null>(null);
  protected readonly width = signal(640);
  protected readonly height = HEIGHT;
  protected readonly pad = PAD;
  protected readonly plotH = HEIGHT - PAD.top - PAD.bottom;

  protected readonly list = computed(() => this.weeks() ?? []);
  protected readonly isEmpty = computed(() => this.list().every(w => w.saisies === 0 && w.validations === 0));
  protected readonly totals = computed(() => ({
    saisies: this.list().reduce((n, w) => n + w.saisies, 0),
    validations: this.list().reduce((n, w) => n + w.validations, 0),
  }));

  protected readonly scale = computed(() => {
    const max = Math.max(0, ...this.list().flatMap(w => [w.saisies, w.validations]));
    const step = niceStep(max);
    const top = Math.max(step, Math.ceil(max / step) * step);
    const ticks: number[] = [];
    for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
    return { top, ticks };
  });

  /** Semaines couvertes par l'axe : les semaines saisies, prolongées jusqu'à celle de l'échéance. */
  private readonly span = computed(() => {
    const list = this.list();
    const d = this.deadline();
    if (!list.length) return 0;
    if (!d) return list.length;
    const first = Date.parse(`${list[0].debut}T00:00:00Z`);
    const until = Math.floor((Date.parse(`${d}T12:00:00Z`) - first) / (7 * 86_400_000)) + 1;
    return Math.max(list.length, Math.min(until, list.length + 26));
  });

  private readonly step = computed(() => {
    const n = this.span();
    return n > 1 ? (this.width() - PAD.left - PAD.right) / (n - 1) : 0;
  });

  protected readonly points = computed(() => this.list().map((w, i) => ({
    w, i,
    x: PAD.left + (this.list().length > 1 ? i * this.step() : (this.width() - PAD.left - PAD.right) / 2),
    ys: this.yOf(w.saisies),
    yv: this.yOf(w.validations),
    label: `S${w.semaine}`,
    showLabel: this.span() <= 10 || i % Math.ceil(this.span() / 10) === 0,
    aria: `Semaine ${w.semaine} (à partir du ${dayMonth(w.debut)}${Date.now() - Date.parse(`${w.debut}T00:00:00Z`) < 7 * 86_400_000 ? ', en cours' : ''}) : ${w.saisies} saisies, ${w.validations} validations`,
  })));

  protected readonly lineS = computed(() => this.points().map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.ys}`).join(''));
  protected readonly lineV = computed(() => this.points().map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.yv}`).join(''));
  protected readonly area = computed(() => {
    const pts = this.points();
    if (!pts.length) return '';
    const base = PAD.top + this.plotH;
    return `${this.lineS()}L${pts[pts.length - 1].x},${base}L${pts[0].x},${base}Z`;
  });

  /** Position du repère d'échéance (interpolée entre deux semaines), `null` hors de la période affichée. */
  protected readonly deadlineX = computed(() => {
    const d = this.deadline();
    const list = this.list();
    if (!d || this.span() < 2) return null;
    const t = Date.parse(`${d}T12:00:00Z`);
    const first = Date.parse(`${list[0].debut}T00:00:00Z`);
    const ratio = (t - first) / (7 * 86_400_000);
    if (ratio < 0 || ratio > this.span()) return null;
    return Math.min(this.width() - PAD.right, PAD.left + ratio * this.step());
  });

  protected readonly tip = computed(() => {
    const i = this.hovered();
    const p = i === null ? null : this.points()[i];
    if (!p) return null;
    const x = Math.min(Math.max(p.x - TIP_W / 2, 0), this.width() - TIP_W);
    const y = Math.max(0, Math.min(p.ys, p.yv) - 70);
    const current = Date.now() - Date.parse(`${p.w.debut}T00:00:00Z`) < 7 * 86_400_000;
    return { x, y, w: TIP_W, title: `Semaine ${p.w.semaine} · ${dayMonth(p.w.debut)}${current ? ' (en cours)' : ''}`, s: p.w.saisies, v: p.w.validations, px: p.x };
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

  protected dayMonth = dayMonth;
}
