import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type ReportTab = 'overview' | 'campagne' | 'formulaires' | 'validation';

/**
 * Onglets du rapport d'activité : navigation entre écrans (liens, `aria-current`), pas un `tablist`.
 * Les écrans à venir portent la mention « En préparation ».
 */
@Component({
  selector: 'app-report-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <nav class="tabs" aria-label="Écrans du rapport d’activité">
      <ul>
        @for (t of tabs(); track t.key) {
          <li>
            <a class="tab" [class.is-active]="t.key === current()" [routerLink]="t.link" [attr.aria-current]="t.key === current() ? 'page' : null">
              {{ t.label }}
              @if (t.soon) { <span class="soon">En préparation</span> }
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
  styles: `
    :host { display: block; }
    .tabs { overflow-x: auto; border-bottom: 1px solid var(--bo-line); scrollbar-width: none; }
    .tabs ul { display: flex; gap: 4px; margin: 0; padding: 0; list-style: none; }
    .tab {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 44px;
      padding: 0 14px;
      color: var(--limtic-text-muted);
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
    }
    .tab::after { content: ''; position: absolute; right: 10px; bottom: -1px; left: 10px; height: 2px; border-radius: 2px 2px 0 0; background: transparent; }
    .tab:hover { color: var(--limtic-text); }
    .tab:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.3); outline-offset: -3px; border-radius: 8px; }
    .tab.is-active { color: var(--limtic-green-ink); }
    .tab.is-active::after { background: var(--limtic-green-ink); }
    .soon { padding: 2px 7px; border-radius: var(--radius-pill); background: var(--bo-hover); color: var(--limtic-text-muted); font-size: 11px; font-weight: 600; }
  `,
})
export class ReportTabs {
  readonly year = input.required<number>();
  readonly current = input.required<ReportTab>();
  readonly staff = input(false);

  protected readonly tabs = computed(() => {
    const y = String(this.year());
    const list = [
      { key: 'overview', label: 'Vue d’ensemble', link: ['/admin/rapport', y], soon: false, staff: false },
      { key: 'campagne', label: 'Campagne', link: ['/admin/rapport', y, 'campagne'], soon: false, staff: false },
      { key: 'formulaires', label: 'Formulaires', link: ['/admin/rapport', y, 'formulaires'], soon: false, staff: false },
      { key: 'validation', label: 'Validation', link: ['/admin/rapport', y, 'validation'], soon: false, staff: true },
      { key: 'controles', label: 'Contrôles', link: ['/admin/rapport', y, 'controles'], soon: true, staff: true },
      { key: 'rapports', label: 'Rapports', link: ['/admin/rapports'], soon: true, staff: true },
    ];
    return list.filter(t => !t.staff || this.staff());
  });
}
