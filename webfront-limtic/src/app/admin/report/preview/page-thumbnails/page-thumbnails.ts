import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output } from '@angular/core';

import { DocPage } from '../../../../report/report-document';

/** Miniatures numérotées des pages : schéma de chaque page (bandeau, titres, lignes), page active encadrée. */
@Component({
  selector: 'app-page-thumbnails',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="thumbs" aria-label="Pages du rapport">
      <ol>
        @for (p of pages(); track p.numero) {
          <li>
            <button type="button" class="thumb" [class.is-active]="p.numero === current()" [attr.aria-current]="p.numero === current() ? 'page' : null"
                    [attr.data-page]="p.numero" (click)="pick.emit(p.numero)" [attr.aria-label]="'Page ' + p.numero + ' : ' + p.label">
              <span class="sheet" aria-hidden="true">
                @for (b of p.blocks; track $index) {
                  @switch (b.kind) {
                    @case ('cover') { <span class="s-cover"><span class="s-cover__t"></span><span class="s-cover__s"></span></span><span class="s-line s-line--c"></span><span class="s-line s-line--c s-line--short"></span> }
                    @case ('heading') { <span class="s-head"></span> }
                    @case ('resume') { @for (i of [1, 2, 3, 4, 5, 6, 7, 8]; track i) { <span class="s-line" [class.s-line--short]="i % 3 === 0"></span> } }
                    @case ('nil') { <span class="s-nil"></span> }
                    @default { <span class="s-table">@for (i of rowsOf(b); track i) { <span class="s-row"></span> }</span> }
                  }
                }
              </span>
              <span class="num">{{ p.numero < 10 ? '0' + p.numero : p.numero }}</span>
            </button>
          </li>
        }
      </ol>
    </nav>
  `,
  styles: `
    :host { display: block; }
    .thumbs ol { display: grid; gap: 10px; margin: 0; padding: 4px; list-style: none; }
    .thumb { display: grid; justify-items: center; gap: 6px; width: 100%; padding: 8px 8px 6px; border: 1px solid transparent; border-radius: 12px; background: none; font: inherit; cursor: pointer; }
    .thumb:hover { background: var(--bo-hover); }
    .thumb.is-active { border-color: var(--limtic-green-ink); background: var(--limtic-green-soft); }
    .thumb:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.3); }
    .sheet { display: flex; flex-direction: column; gap: 3px; width: 72px; height: 102px; overflow: hidden; padding: 7px 6px; border-radius: 3px; background: var(--limtic-white); box-shadow: 0 1px 3px rgb(var(--limtic-dark-rgb) / 0.18); }
    .s-cover { display: grid; gap: 3px; margin: -7px -6px 6px; padding: 10px 6px; background: var(--limtic-dark); }
    .s-cover__t { width: 70%; height: 4px; border-radius: 2px; background: rgb(var(--limtic-white-rgb) / 0.85); }
    .s-cover__s { width: 45%; height: 3px; border-radius: 2px; background: var(--limtic-lime); }
    .s-head { width: 60%; height: 4px; margin: 3px 0 2px; border-radius: 2px; background: var(--limtic-dark); }
    .s-line { height: 2px; border-radius: 1px; background: #D5DBDA; }
    .s-line--short { width: 60%; }
    .s-line--c { align-self: center; width: 70%; }
    .s-nil { width: 30%; height: 3px; border-radius: 2px; background: #C2CAC9; }
    .s-table { display: grid; gap: 2px; padding-top: 3px; border-top: 3px solid #E4E8E7; }
    .s-row { height: 2px; background: #E1E6E5; }
    .num { color: var(--limtic-text-muted); font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .thumb.is-active .num { color: var(--limtic-green-ink); }
  `,
})
export class PageThumbnails {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly pages = input.required<DocPage[]>();
  readonly current = input(1);
  readonly pick = output<number>();

  constructor() {
    effect(() => {
      const n = this.current();
      if (typeof window === 'undefined') return;
      this.host.nativeElement.querySelector<HTMLElement>(`[data-page="${n}"]`)?.scrollIntoView({ block: 'nearest' });
    });
  }

  protected rowsOf(b: DocPage['blocks'][number]): number[] {
    const n = b.kind === 'table' ? b.rows.length : b.kind === 'summary' ? b.lines.length : b.kind === 'budget' ? Math.max(1, b.lines.length) : 1;
    return Array.from({ length: Math.min(18, n) }, (_, i) => i);
  }
}
