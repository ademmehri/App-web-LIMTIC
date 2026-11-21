import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal,
} from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { NewsCategory } from '../../models/news.model';

const SEARCH_DEBOUNCE_MS = 250;
let seq = 0;

/**
 * « Parcourir par catégorie » : titre et recherche arrondie (debounce 250 ms), puis barre de
 * catégories en onglets ARIA (flèches, Début, Fin). Site public et back-office.
 */
@Component({
  selector: 'app-news-category-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './news-category-bar.html',
  styleUrl: './news-category-bar.css',
})
export class NewsCategoryBar {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly id = `ncb-${++seq}`;

  readonly categories = input.required<NewsCategory[]>();
  readonly active = input('');
  readonly query = input('');
  readonly heading = input<string | null>('Parcourir par catégorie');
  /** Identifiant de la zone de résultats (onglet → panneau). */
  readonly panelId = input.required<string>();
  readonly searchLabel = input('Rechercher une actualité');
  readonly searchPlaceholder = input('Rechercher une actualité');

  readonly selected = output<string>();
  readonly search = output<string>();

  protected readonly text = signal('');
  private debounce: ReturnType<typeof setTimeout> | undefined;
  private lastEmitted: string | null = null;

  constructor() {
    effect(() => {
      const q = this.query();
      if (q !== this.lastEmitted) this.text.set(q);
      this.lastEmitted = null;
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.debounce));
  }

  protected readonly tabs = computed<NewsCategory[]>(() => [{ slug: '', nom: 'Toutes' }, ...this.categories()]);

  protected pick(slug: string): void {
    if (slug !== this.active()) this.selected.emit(slug);
  }

  protected onKey(e: KeyboardEvent, index: number): void {
    const count = this.categories().length + 1;
    const next = e.key === 'ArrowRight' ? index + 1 : e.key === 'ArrowLeft' ? index - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const target = (next + count) % count;
    const buttons = this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[target]?.focus();
    buttons[target]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.pick(this.tabs()[target].slug);
  }

  protected onInput(value: string): void {
    this.text.set(value);
    clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.emitQuery(value), SEARCH_DEBOUNCE_MS);
  }

  protected emitQuery(q: string): void {
    clearTimeout(this.debounce);
    if (q === this.query()) return;
    this.lastEmitted = q;
    this.search.emit(q);
  }

  protected clear(input: HTMLInputElement): void {
    this.text.set('');
    this.emitQuery('');
    input.focus();
  }
}
