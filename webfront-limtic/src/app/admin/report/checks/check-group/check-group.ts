import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { CheckResult, SectionCode } from '../../../../models/report.model';
import { SECTION_CONFIG } from '../../../../report/report-sections.config';
import { CheckRow } from '../check-row/check-row';

let seq = 0;

/** Contrôles d'une rubrique (F1 à F18), repliables : code, titre et compteurs par niveau. */
@Component({
  selector: 'app-check-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, CheckRow],
  template: `
    @let c = config();
    <section class="group" [attr.aria-labelledby]="uid + '-t'">
      <h3 class="group__head">
        <button type="button" class="group__toggle" [id]="uid + '-t'" [attr.aria-expanded]="open()" [attr.aria-controls]="uid" (click)="open.set(!open())">
          <span class="group__code">{{ code() }}</span>
          <span class="group__title">{{ c.titre }}</span>
          <span class="group__counts">
            @if (counts().bloquants) { <span class="count count--danger">{{ counts().bloquants }} <span class="visually-hidden">bloquant(s)</span><app-icon name="close" [size]="12" /></span> }
            @if (counts().avertissements) { <span class="count count--warn">{{ counts().avertissements }} <span class="visually-hidden">avertissement(s)</span><app-icon name="alert" [size]="12" /></span> }
            @if (counts().reussis) { <span class="count count--ok">{{ counts().reussis }} <span class="visually-hidden">réussi(s)</span><app-icon name="check" [size]="12" /></span> }
            @if (counts().ignores) { <span class="count">{{ counts().ignores }} <span class="visually-hidden">ignoré(s)</span><app-icon name="eyeOff" [size]="12" /></span> }
          </span>
          <app-icon class="group__chevron" [class.is-open]="open()" name="chevron" [size]="16" />
        </button>
      </h3>
      @if (open()) {
        <div class="group__body" [id]="uid">
          @for (r of results(); track r.id) {
            <app-check-row [result]="r" [year]="year()" [canIgnore]="canIgnore()" (ignore)="ignore.emit($event)" (restore)="restore.emit($event)" />
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host { display: block; }
    .group { border: 1px solid var(--bo-line); border-radius: 14px; background: var(--bo-card); }
    .group__head { margin: 0; font-size: inherit; }
    .group__toggle { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 10px 16px; border: 0; border-radius: 14px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
    .group__toggle:hover { background: #FAFBFA; }
    .group__toggle:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.3); outline-offset: -3px; }
    .group__code { flex: none; min-width: 40px; padding: 3px 8px; border-radius: 8px; background: var(--limtic-dark); color: var(--limtic-white); font-size: 12px; font-weight: 700; text-align: center; font-variant-numeric: tabular-nums; }
    .group__title { flex: 1; min-width: 0; font-size: 14.5px; font-weight: 650; }
    .group__counts { display: flex; flex-wrap: wrap; gap: 6px; }
    .count { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border-radius: var(--radius-pill); background: var(--bo-hover); color: var(--limtic-text-muted); font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .count--danger { background: var(--bo-danger-soft); color: var(--limtic-danger); }
    .count--warn { background: var(--limtic-amber-soft); color: var(--limtic-amber-ink); }
    .count--ok { background: var(--limtic-green-soft); color: var(--limtic-green-ink); }
    .group__chevron { color: var(--limtic-text-muted); transition: transform 150ms; }
    .group__chevron.is-open { transform: rotate(180deg); }
    .group__body { padding: 0 16px 4px; border-top: 1px solid var(--bo-line); }
    @media (max-width: 640px) {
      .group__toggle { flex-wrap: wrap; }
      .group__counts { order: 3; width: 100%; padding-left: 52px; }
    }
    @media (prefers-reduced-motion: reduce) { .group__chevron { transition: none; } }
  `,
})
export class CheckGroup {
  protected readonly uid = `cg-${++seq}`;

  readonly code = input.required<SectionCode>();
  readonly results = input.required<CheckResult[]>();
  /** Tous les contrôles de la rubrique, pour les compteurs (indépendants de l'onglet). */
  readonly all = input.required<CheckResult[]>();
  readonly year = input.required<number>();
  readonly canIgnore = input(false);
  readonly open = model(true);

  readonly ignore = output<CheckResult>();
  readonly restore = output<CheckResult>();

  protected readonly config = computed(() => SECTION_CONFIG.get(this.code())!);
  protected readonly counts = computed(() => {
    const a = this.all();
    const n = (f: (r: CheckResult) => boolean) => a.filter(f).length;
    return {
      bloquants: n(r => r.niveau === 'BLOQUANT' && r.etat === 'ECHEC'),
      avertissements: n(r => r.niveau === 'AVERTISSEMENT' && r.etat === 'ECHEC'),
      reussis: n(r => r.etat === 'REUSSI'),
      ignores: n(r => r.etat === 'IGNORE'),
    };
  });
}
