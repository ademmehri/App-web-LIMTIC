import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ProjectStatus } from '../../models/project.model';
import { STATUS_LABEL } from '../project-utils';

/** Pastille de statut : point coloré et libellé. `tone="glass"` : sur une image. */
@Component({
  selector: 'app-project-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '"status status--" + status().toLowerCase() + " status--" + tone()' },
  template: `<span class="status__dot" aria-hidden="true"></span>{{ label() }}`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 26px;
      padding: 0 11px 0 9px;
      border-radius: var(--radius-pill);
      font-size: 0.75rem;
      font-weight: 600;
      line-height: 1;
      white-space: nowrap;
    }
    .status__dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
    :host(.status--plain) { background: var(--limtic-bg); color: var(--limtic-text); }
    :host(.status--card) { background: rgb(var(--limtic-white-rgb) / 0.94); color: var(--limtic-text); box-shadow: 0 1px 2px rgb(var(--limtic-dark-rgb) / 0.12); }
    :host(.status--glass) { background: rgb(var(--limtic-white-rgb) / 0.16); color: var(--limtic-white); backdrop-filter: blur(6px); }
    :host(.status--plain) .status__dot, :host(.status--card) .status__dot { background: var(--dot); }
    :host(.status--en_cours) { --dot: var(--limtic-green); }
    :host(.status--a_venir) { --dot: var(--limtic-teal); }
    :host(.status--termine) { --dot: rgb(var(--limtic-dark-rgb) / 0.38); }
    :host(.status--suspendu) { --dot: var(--limtic-amber); }
    :host(.status--glass.status--en_cours) .status__dot { background: var(--limtic-lime); }
  `,
})
export class ProjectStatusPill {
  readonly status = input.required<ProjectStatus>();
  readonly tone = input<'plain' | 'card' | 'glass'>('plain');
  protected readonly label = computed(() => STATUS_LABEL[this.status()]);
}
