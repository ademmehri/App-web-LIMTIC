import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Icon } from '../../shared/icon/icon';

/** Pagination numérotée centrée : première, dernière, voisines de la page active, ellipses. */
@Component({
  selector: 'app-news-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (count() > 1) {
      <nav class="pager" [attr.aria-label]="label()">
        <button type="button" class="pager__step" [disabled]="page() <= 1" (click)="go(page() - 1)">
          <app-icon class="pager__back" name="arrow" [size]="16" /><span class="visually-hidden">Page précédente</span>
        </button>
        <ol class="pager__list">
          @for (p of pages(); track $index) {
            <li>
              @if (p === null) {
                <span class="pager__gap" aria-hidden="true">…</span>
              } @else {
                <button type="button" class="pager__num" [class.is-active]="p === page()" [attr.aria-current]="p === page() ? 'page' : null"
                        (click)="go(p)"><span class="visually-hidden">Page </span>{{ p }}</button>
              }
            </li>
          }
        </ol>
        <button type="button" class="pager__step" [disabled]="page() >= count()" (click)="go(page() + 1)">
          <app-icon name="arrow" [size]="16" /><span class="visually-hidden">Page suivante</span>
        </button>
      </nav>
    }
  `,
  styleUrl: './news-pagination.css',
})
export class NewsPagination {
  readonly page = input.required<number>();
  readonly total = input.required<number>();
  readonly size = input.required<number>();
  readonly label = input('Pagination des actualités');
  readonly changed = output<number>();

  protected readonly count = computed(() => Math.max(1, Math.ceil(this.total() / this.size())));
  protected readonly pages = computed(() => {
    const n = this.count();
    const p = this.page();
    const set = [...new Set([1, n, p - 1, p, p + 1].filter(i => i >= 1 && i <= n))].sort((a, b) => a - b);
    const out: (number | null)[] = [];
    set.forEach((v, i) => {
      if (i && v - set[i - 1] === 2) out.push(v - 1);
      else if (i && v - set[i - 1] > 2) out.push(null);
      out.push(v);
    });
    return out;
  });

  protected go(p: number): void {
    if (p >= 1 && p <= this.count() && p !== this.page()) this.changed.emit(p);
  }
}
