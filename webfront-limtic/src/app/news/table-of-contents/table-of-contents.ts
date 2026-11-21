import {
  ChangeDetectionStrategy, Component, DestroyRef, afterRenderEffect, inject, input, signal,
} from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { TocEntry } from '../news-rich-text';

let seq = 0;

/**
 * Sommaire généré à partir des intertitres h2 / h3 du contenu. Les entrées sont calculées sur le
 * HTML (rendu serveur) ; dans le navigateur, les identifiants sont posés sur les titres et l'entrée
 * en cours de lecture est surlignée. Sous 1024 px : bloc repliable au-dessus du contenu.
 */
@Component({
  selector: 'app-table-of-contents',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <nav class="toc" [class.is-open]="open()" [attr.aria-labelledby]="id + '-t'">
      <h2 class="toc__title" [id]="id + '-t'">
        <button type="button" class="toc__toggle" [attr.aria-expanded]="open()" [attr.aria-controls]="id + '-l'" (click)="open.set(!open())">
          Sommaire <app-icon class="toc__chevron" name="chevron" [size]="16" />
        </button>
        <span class="toc__label">Sommaire</span>
      </h2>
      <ol class="toc__list" [id]="id + '-l'">
        @for (e of entries(); track e.id) {
          <li [class.toc__sub]="e.level === 3">
            <a class="toc__link" [href]="'#' + e.id" [class.is-active]="active() === e.id" [attr.aria-current]="active() === e.id ? 'location' : null"
               (click)="go($event, e.id)">{{ e.text }}</a>
          </li>
        }
      </ol>
    </nav>
  `,
  styleUrl: './table-of-contents.css',
})
export class TableOfContents {
  protected readonly id = `toc-${++seq}`;

  readonly entries = input.required<TocEntry[]>();
  /** Conteneur du contenu de l'article (titres h2 / h3). */
  readonly target = input.required<HTMLElement>();

  protected readonly open = signal(false);
  protected readonly active = signal<string | null>(null);
  private observer: IntersectionObserver | null = null;

  constructor() {
    afterRenderEffect(() => {
      const entries = this.entries();
      const root = this.target();
      this.observer?.disconnect();
      const headings = Array.from(root.querySelectorAll<HTMLElement>('h2, h3')).filter(h => h.textContent?.trim());
      headings.forEach((h, i) => {
        if (!entries[i]) return;
        h.id = entries[i].id;
        h.tabIndex = -1;
      });
      if (typeof IntersectionObserver === 'undefined' || !headings.length) return;
      const visible = new Set<string>();
      this.observer = new IntersectionObserver(changes => {
        for (const c of changes) {
          if (c.isIntersecting) visible.add(c.target.id);
          else visible.delete(c.target.id);
        }
        const first = entries.find(e => visible.has(e.id));
        if (first) this.active.set(first.id);
        else {
          const above = headings.filter(h => h.getBoundingClientRect().top < 120).pop();
          if (above) this.active.set(above.id);
        }
      }, { rootMargin: '-96px 0px -55% 0px' });
      headings.forEach(h => this.observer!.observe(h));
    });
    inject(DestroyRef).onDestroy(() => this.observer?.disconnect());
  }

  protected go(event: MouseEvent, id: string): void {
    const el = this.target().querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!el) return;
    event.preventDefault();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
    history.replaceState(history.state, '', `#${id}`);
    this.active.set(id);
    this.open.set(false);
  }
}
