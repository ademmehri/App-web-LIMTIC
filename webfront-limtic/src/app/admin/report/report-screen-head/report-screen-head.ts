import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';

/**
 * En-tête des écrans « Contrôles », « Récapitulatif », « Aperçu » et « Rapports » : surtitre, titre, sélecteur
 * d'année, phrase d'introduction et actions projetées (`[head-actions]`), sous-ligne projetée (`[head-meta]`).
 */
@Component({
  selector: 'app-report-screen-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="head bo-card" [attr.aria-labelledby]="id() + '-title'">
      <div class="head__text">
        <p class="eyebrow">Rapport d’activité</p>
        <div class="title-row">
          <h2 class="title" [id]="id() + '-title'">{{ heading() }}</h2>
          @if (years().length > 1) {
            <label class="year">
              <span class="visually-hidden">Année du rapport</span>
              <select (change)="onYear($event)">
                @for (y of years(); track y) { <option [value]="y" [selected]="y === year()">{{ y }}</option> }
              </select>
              <app-icon class="year__chevron" name="chevron" [size]="14" />
            </label>
          }
          <ng-content select="[head-badge]" />
        </div>
        @if (lead()) { <p class="lead">{{ lead() }}</p> }
        <ng-content select="[head-meta]" />
      </div>
      <div class="head__actions"><ng-content select="[head-actions]" /></div>
    </section>
  `,
  styles: `
    :host { display: block; }
    .head { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px 24px; padding: 22px 24px; }
    .head__text { flex: 1 1 420px; min-width: 0; }
    .head__actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .head__actions:empty { display: none; }
    .eyebrow { margin: 0; color: var(--limtic-green-ink); font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
    .title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin-top: 6px; }
    .title { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; }
    .lead { max-width: 76ch; margin: 8px 0 0; color: var(--limtic-text-muted); font-size: 14px; line-height: 1.5; }
    .year { position: relative; display: inline-flex; align-items: center; }
    .year select { height: 34px; padding: 0 32px 0 12px; border: 1px solid var(--bo-line); border-radius: 10px; background: var(--limtic-white); color: var(--limtic-text); font: inherit; font-size: 13.5px; font-weight: 600; appearance: none; cursor: pointer; }
    .year select:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.25); border-color: var(--limtic-green-ink); }
    .year__chevron { position: absolute; right: 10px; color: var(--limtic-text-muted); pointer-events: none; }
    @media (max-width: 640px) {
      .head { padding: 18px 16px; }
      .title { font-size: 22px; }
      .head__actions { width: 100%; }
    }
  `,
})
export class ReportScreenHead {
  readonly id = input('screen');
  readonly heading = input.required<string>();
  readonly year = input.required<number>();
  readonly years = input<number[]>([]);
  readonly lead = input('');

  readonly yearChange = output<number>();

  protected onYear(e: Event): void {
    this.yearChange.emit(Number((e.target as HTMLSelectElement).value));
  }
}
