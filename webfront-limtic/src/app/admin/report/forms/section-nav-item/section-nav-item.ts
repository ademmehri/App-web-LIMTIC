import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/icon/icon';
import { SectionState } from '../../../../models/report.model';
import { STATE_LABEL } from '../../../../report/report-sections';

/** Entrée du menu des rubriques : code, titre court, compteurs, état et chevron ; `aria-current` sur l'active. */
@Component({
  selector: 'app-section-nav-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <a class="item" [class.is-active]="active()" [routerLink]="link()" [attr.aria-current]="active() ? 'page' : null">
      <span class="code" aria-hidden="true">{{ code() }}</span>
      <span class="text">
        <span class="title"><span class="visually-hidden">{{ code() }} : </span>{{ label() }}</span>
        <span class="sub">{{ sub() }}</span>
      </span>
      <span class="state" [class]="'state state--' + state().toLowerCase()">{{ stateLabel[state()] }}</span>
      <app-icon class="chev" name="next" [size]="14" />
    </a>
  `,
  styles: `
    :host { display: block; }
    .item {
      position: relative; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto 14px; align-items: center; gap: 10px;
      padding: 9px 10px 9px 12px; border-radius: 12px; color: var(--limtic-text); text-decoration: none;
      transition: background-color 0.12s ease;
    }
    .item:hover { background: var(--bo-hover); }
    .item:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.3); outline-offset: -2px; }
    .item.is-active { background: var(--limtic-green-soft); }
    .item.is-active::before { content: ''; position: absolute; top: 9px; bottom: 9px; left: 0; width: 3px; border-radius: 0 3px 3px 0; background: var(--limtic-green-ink); }
    .code {
      display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--limtic-green-soft);
      color: var(--limtic-green-ink); font-size: 11.5px; font-weight: 750; font-variant-numeric: tabular-nums;
    }
    .item.is-active .code { background: var(--limtic-white); }
    .text { display: grid; gap: 1px; min-width: 0; }
    .title { display: -webkit-box; overflow: hidden; font-size: 13.5px; font-weight: 650; line-height: 1.3; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
    .sub { overflow: hidden; color: var(--limtic-text-muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
    .state { padding: 2px 7px; border-radius: var(--radius-pill); background: var(--bo-hover); color: var(--limtic-text-muted); font-size: 11px; font-weight: 650; white-space: nowrap; }
    .state--en_cours { background: var(--limtic-petrol-soft); color: var(--limtic-petrol); }
    .state--a_valider { background: var(--limtic-amber-soft); color: var(--limtic-amber-ink); }
    .state--complete { background: var(--limtic-green-soft); color: var(--limtic-green-ink); }
    .item.is-active .state--complete { background: var(--limtic-white); }
    .chev { color: var(--bo-faint); }
  `,
})
export class SectionNavItem {
  readonly code = input.required<string>();
  readonly label = input.required<string>();
  readonly sub = input('');
  readonly state = input.required<SectionState>();
  readonly active = input(false);
  readonly link = input.required<string[]>();

  protected readonly stateLabel = STATE_LABEL;
}
