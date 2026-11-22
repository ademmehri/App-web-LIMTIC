import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { num } from '../report-format';

export type SegmentTone = 'past' | 'current' | 'future' | 'draft' | 'submitted' | 'validated' | 'locked' | 'rejected';

export interface PipelineSegment {
  key: string;
  label: string;
  /** Grand chiffre sous la barre ; `undefined` : pas de chiffre ; `null` : donnée indisponible (« — »). */
  value?: number | null;
  /** Ligne secondaire : date prévue ou réelle, part du total… */
  caption?: string;
  tone: SegmentTone;
  /** Complément lu par les lecteurs d'écran (« étape actuelle »). */
  state?: string;
}

/**
 * Barre segmentée : segments égaux (étapes) ou proportionnels (effectifs), chiffre et libellé sous chaque
 * segment. Sélectionnable : chaque segment est un bouton bascule (filtre). Outils d'en-tête projetés
 * avec `[pipeline-tools]`.
 */
@Component({
  selector: 'app-campaign-pipeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="bo-card pipe" [attr.aria-labelledby]="id + '-t'">
      <header class="pipe__head">
        <h2 class="bo-card__title" [id]="id + '-t'">{{ heading() }}</h2>
        <ng-content select="[pipeline-tools]" />
        <p class="pipe__total">{{ total() }}</p>
      </header>
      <ol class="segs" [class.is-prop]="proportional()" [class.has-pick]="selected() !== null" [attr.aria-label]="heading()">
        @for (s of view(); track s.key) {
          <li [class]="'seg seg--' + s.tone + ' ' + s.width" [class.is-picked]="selected() === s.key">
            @if (selectable()) {
              <button type="button" class="seg__in" [attr.aria-pressed]="selected() === s.key" [attr.aria-label]="s.aria" (click)="toggle(s.key)">
                <span class="seg__bar" aria-hidden="true"></span>
                @if (s.value !== undefined) { <span class="seg__value" aria-hidden="true">{{ s.shown }}</span> }
                <span class="seg__label" aria-hidden="true">{{ s.label }}</span>
                @if (s.caption) { <span class="seg__caption" aria-hidden="true">{{ s.caption }}</span> }
              </button>
            } @else {
              <span class="seg__in">
                <span class="seg__bar" aria-hidden="true"></span>
                @if (s.value !== undefined) { <span class="seg__value">{{ s.shown }}</span> }
                <span class="seg__label">{{ s.label }}@if (s.state) {<span class="visually-hidden"> ({{ s.state }})</span>}</span>
                @if (s.caption) { <span class="seg__caption">{{ s.caption }}</span> }
              </span>
            }
          </li>
        }
      </ol>
    </section>
  `,
  styleUrls: ['./campaign-pipeline.css', '../report-states.css', '../report-bars.css'],
})
export class CampaignPipeline {
  private static seq = 0;
  protected readonly id = `pipe-${++CampaignPipeline.seq}`;

  readonly heading = input.required<string>();
  /** Total affiché à droite (« 412 enregistrements »). */
  readonly total = input('');
  readonly segments = input.required<PipelineSegment[]>();
  readonly proportional = input(false);
  readonly selectable = input(false);
  readonly selected = input<string | null>(null);
  /** Unité lue avec le chiffre (« enregistrements »). */
  readonly unit = input('');

  readonly pick = output<string | null>();

  protected readonly view = computed(() => {
    const list = this.segments();
    const sum = list.reduce((n, s) => n + (s.value ?? 0), 0);
    return list.map(s => {
      const share = sum > 0 && typeof s.value === 'number' ? Math.round((s.value / sum) * 100) : 0;
      const shown = s.value === undefined ? '' : num(s.value);
      return {
        ...s, shown,
        width: this.proportional() && sum > 0 ? `w${share}` : '',
        aria: `${s.label} : ${s.value === null ? 'donnée indisponible' : `${shown} ${this.unit()}`.trim()}${sum > 0 && s.value ? `, ${share} %` : ''}${s.state ? `, ${s.state}` : ''}`,
      };
    });
  });

  protected toggle(key: string): void {
    this.pick.emit(this.selected() === key ? null : key);
  }
}
