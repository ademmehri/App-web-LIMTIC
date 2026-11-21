import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { NewsLinkOption } from '../../../models/news.model';
import { normalize } from '../../../news/news-utils';

const MAX_RESULTS = 8;

/** Choix d'un élément du site par recherche (motif combobox ARIA). */
@Component({
  selector: 'app-news-link-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (value(); as v) {
      <div class="chosen">
        <span class="chosen__text"><strong>{{ v.titre }}</strong>@if (v.detail) { <span>{{ v.detail }}</span> }</span>
        <button type="button" class="bo-btn bo-btn--sm bo-btn--ghost" (click)="clear()">Changer</button>
      </div>
    } @else {
      <div class="box">
        <app-icon class="box__icon" name="search" [size]="16" />
        <input [id]="inputId()" type="text" role="combobox" autocomplete="off" aria-autocomplete="list"
               [attr.aria-expanded]="open() && results().length > 0" [attr.aria-controls]="inputId() + '-list'"
               [attr.aria-activedescendant]="open() && results().length ? inputId() + '-o' + active() : null"
               [placeholder]="loading() ? 'Chargement…' : placeholder()" [disabled]="loading()" [value]="query()"
               (input)="onInput($any($event.target).value)" (focus)="open.set(true)" (blur)="close()" (keydown)="onKey($event)" />
      </div>
      @if (open() && query().trim() && !results().length) {
        <p class="none" role="status">Aucun résultat.</p>
      }
      @if (open() && results().length) {
        <ul class="list" role="listbox" [id]="inputId() + '-list'">
          @for (o of results(); track o.ref; let i = $index) {
            <li role="option" [id]="inputId() + '-o' + i" [attr.aria-selected]="i === active()" [class.is-active]="i === active()"
                (mousedown)="$event.preventDefault(); pick(o)">
              <strong>{{ o.titre }}</strong>@if (o.detail) { <span>{{ o.detail }}</span> }
            </li>
          }
        </ul>
      }
    }
  `,
  styleUrl: './news-link-picker.css',
})
export class NewsLinkPicker {
  readonly inputId = input.required<string>();
  readonly options = input.required<NewsLinkOption[]>();
  readonly value = input<NewsLinkOption | null>(null);
  readonly loading = input(false);
  readonly placeholder = input('Rechercher…');
  readonly picked = output<NewsLinkOption | null>();

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);

  protected readonly results = computed(() => {
    const terms = normalize(this.query()).split(/\s+/).filter(Boolean);
    const list = terms.length
      ? this.options().filter(o => { const hay = normalize(`${o.titre} ${o.detail}`); return terms.every(t => hay.includes(t)); })
      : this.options();
    return list.slice(0, MAX_RESULTS);
  });

  protected onInput(v: string): void {
    this.query.set(v);
    this.active.set(0);
    this.open.set(true);
  }

  protected onKey(e: KeyboardEvent): void {
    const n = this.results().length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.open.set(true);
      if (n) this.active.set((this.active() + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else if (e.key === 'Enter' && this.open() && n) {
      e.preventDefault();
      this.pick(this.results()[this.active()]);
    } else if (e.key === 'Escape' && this.open()) {
      e.stopPropagation();
      this.open.set(false);
    }
  }

  protected pick(o: NewsLinkOption): void {
    this.query.set('');
    this.open.set(false);
    this.picked.emit(o);
  }

  protected clear(): void {
    this.picked.emit(null);
  }

  protected close(): void {
    this.open.set(false);
  }
}
