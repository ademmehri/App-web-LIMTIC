import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output,
  signal, viewChild,
} from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { normalize } from '../../researchers/researcher-labels';

export interface MenuOption {
  value: string;
  label: string;
  /** Effectif compatible avec les autres filtres. */
  count?: number;
}

let uid = 0;
const SEARCH_THRESHOLD = 7;

/**
 * Filtre en ligne « Libellé : valeur ▾ ». Ouvre une liste à choix unique,
 * avec un champ de recherche quand elle est longue (motif combobox ARIA).
 */
@Component({
  selector: 'app-filter-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './filter-menu.html',
  styleUrl: './filter-menu.css',
  host: {
    '[class.is-open]': 'open()',
    '[class.align-end]': 'align() === "end"',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class FilterMenu {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly options = input.required<MenuOption[]>();
  /** Option de valeur vide placée en tête ; `null` pour un menu sans « Tous ». */
  readonly allLabel = input<string | null>('Tous');
  /** Valeur par défaut : le menu n'est pas mis en évidence tant qu'elle est choisie. */
  readonly defaultValue = input('');
  /** Bord d'alignement du menu ouvert (« end » près du bord droit de l'écran). */
  readonly align = input<'start' | 'end'>('start');
  readonly selected = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  protected readonly id = `filter-menu-${++uid}`;
  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly active = signal(0);

  private readonly items = computed<MenuOption[]>(() => {
    const all = this.allLabel();
    return all === null ? this.options() : [{ value: '', label: all }, ...this.options()];
  });
  protected readonly searchable = computed(() => this.options().length >= SEARCH_THRESHOLD);
  protected readonly visible = computed(() => {
    const q = normalize(this.query().trim());
    return q ? this.items().filter(o => normalize(o.label).includes(q)) : this.items();
  });
  protected readonly current = computed(() =>
    this.items().find(o => o.value === this.value())?.label ?? this.allLabel() ?? '');
  protected readonly activeId = computed(() =>
    this.visible().length ? `${this.id}-opt-${this.active()}` : null);

  protected toggle(): void {
    if (this.open()) this.close(false);
    else this.show();
  }

  private show(): void {
    this.query.set('');
    this.active.set(Math.max(0, this.items().findIndex(o => o.value === this.value())));
    this.open.set(true);
    afterNextRender(() => {
      (this.search()?.nativeElement ?? this.list()?.nativeElement)?.focus();
      this.scrollToActive();
    }, { injector: this.injector });
  }

  protected close(focusTrigger: boolean): void {
    this.open.set(false);
    if (focusTrigger) this.trigger().nativeElement.focus();
  }

  protected choose(o: MenuOption): void {
    if (o.value !== this.value()) this.selected.emit(o.value);
    this.close(true);
  }

  protected onQuery(value: string): void {
    this.query.set(value);
    this.active.set(0);
  }

  protected onTriggerKeydown(event: KeyboardEvent): void {
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !this.open()) {
      event.preventDefault();
      this.show();
    }
  }

  protected onPanelKeydown(event: KeyboardEvent): void {
    const last = this.visible().length - 1;
    const inSearch = event.target instanceof HTMLInputElement;
    switch (event.key) {
      case 'ArrowDown': this.move(Math.min(last, this.active() + 1), event); break;
      case 'ArrowUp': this.move(Math.max(0, this.active() - 1), event); break;
      case 'Home': if (!inSearch) this.move(0, event); break;
      case 'End': if (!inSearch) this.move(last, event); break;
      case 'Enter':
      case ' ':
        if (event.key === ' ' && inSearch) return;
        event.preventDefault();
        if (this.visible()[this.active()]) this.choose(this.visible()[this.active()]);
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
        break;
      case 'Tab': this.close(false); break;
    }
  }

  private move(index: number, event: Event): void {
    event.preventDefault();
    this.active.set(index);
    this.scrollToActive();
  }

  private scrollToActive(): void {
    const id = this.activeId();
    if (id) this.host.nativeElement.querySelector(`#${id}`)?.scrollIntoView({ block: 'nearest' });
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close(false);
  }
}
