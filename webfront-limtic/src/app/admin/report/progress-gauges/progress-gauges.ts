import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { num } from '../report-format';

const R = 42;
const C = 2 * Math.PI * R;

interface Gauge {
  key: string;
  title: string;
  value: string;
  unit: string;
  sub: string;
  ratio: number | null;
  /** Équivalent textuel de la jauge. */
  aria: string;
}

/**
 * Deux jauges circulaires : part des lignes validées (ou verrouillées), rubriques complètes sur 18.
 * Chaque jauge porte son équivalent textuel ; une donnée indisponible s'affiche « — ».
 */
@Component({
  selector: 'app-progress-gauges',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="gauges">
      @for (g of gauges(); track g.key) {
        <li class="gauge">
          <p class="gauge__title">{{ g.title }}</p>
          <p class="gauge__sub">{{ g.sub }}</p>
          <div class="gauge__ring" role="img" [attr.aria-label]="g.aria">
            <svg viewBox="0 0 100 100" width="112" height="112" aria-hidden="true">
              <circle class="track" cx="50" cy="50" [attr.r]="r" />
              @if (g.ratio !== null && g.ratio > 0) {
                <circle class="fill" cx="50" cy="50" [attr.r]="r" [attr.stroke-dasharray]="dash(g.ratio)" transform="rotate(-90 50 50)" />
              }
            </svg>
            <span class="gauge__value" aria-hidden="true">{{ g.value }}@if (g.unit) {<small>{{ g.unit }}</small>}</span>
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; }
    .gauges { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; height: 100%; margin: 0; padding: 0; list-style: none; }
    .gauge { display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; }
    .gauge__title { margin: 0; font-size: 14px; font-weight: 700; }
    .gauge__sub { margin: 0 0 12px; color: var(--limtic-text-muted); font-size: 12.5px; }
    .gauge__ring { position: relative; display: grid; place-items: center; width: 112px; height: 112px; }
    .gauge__ring svg { position: absolute; inset: 0; }
    .track { fill: none; stroke: var(--bo-hover); stroke-width: 7; }
    .fill { fill: none; stroke: var(--chart-1); stroke-width: 7; stroke-linecap: round; transition: stroke-dasharray 0.4s ease; }
    .gauge__value { font-size: 24px; font-weight: 750; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
    .gauge__value small { margin-left: 1px; color: var(--limtic-text-muted); font-size: 13px; font-weight: 600; }
    @media (prefers-reduced-motion: reduce) { .fill { transition: none; } }
  `,
})
export class ProgressGauges {
  readonly validated = input<number | null>(null);
  readonly total = input<number | null>(null);
  readonly sectionsDone = input<number | null>(null);
  readonly sectionsTotal = input(18);

  protected readonly r = R;

  protected readonly gauges = computed<Gauge[]>(() => {
    const v = this.validated();
    const t = this.total();
    const d = this.sectionsDone();
    const st = this.sectionsTotal();
    const pct = v !== null && t ? Math.round((v / t) * 100) : null;
    return [
      {
        key: 'validation', title: 'Validation', unit: pct === null ? '' : '%', value: pct === null ? '—' : String(pct), ratio: pct === null ? null : pct / 100,
        sub: v !== null && t !== null ? `${num(v)} lignes validées sur ${num(t)}` : 'Donnée indisponible',
        aria: pct === null ? 'Validation : donnée indisponible' : `Validation : ${pct} % des lignes validées (${v} sur ${t})`,
      },
      {
        key: 'sections', title: 'Rubriques complètes', unit: d === null ? '' : `/${st}`, value: d === null ? '—' : String(d), ratio: d === null ? null : d / st,
        sub: 'Validées ou marquées « Néant »',
        aria: d === null ? 'Rubriques complètes : donnée indisponible' : `Rubriques complètes : ${d} sur ${st}`,
      },
    ];
  });

  protected dash(ratio: number): string {
    return `${(Math.min(1, ratio) * C).toFixed(2)} ${C.toFixed(2)}`;
  }
}
