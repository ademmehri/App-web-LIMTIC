import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon, IconName } from '../../shared/icon/icon';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { NewsSummary } from '../../models/news.model';
import { STATUS_LABEL, authorName, dateTime, displayDate, effectiveStatus, shortDate } from '../news-utils';

export interface NewsCardAction {
  key: string;
  label: string;
  icon: IconName;
  danger?: boolean;
}

let seq = 0;

/**
 * Carte d'actualité (grille de /actualites, actualités liées, back-office).
 * Mode administration : statut et étoile « À la une » sur l'image, barre d'actions au survol
 * (et toujours visible sur écran tactile), menu « ⋯ » fourni par la page.
 */
@Component({
  selector: 'app-news-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  templateUrl: './news-card.html',
  styleUrls: ['./news-card.css', './news-card-admin.css'],
  host: { '(document:click)': 'onDocumentClick($event)', '(document:keydown.escape)': 'closeMenu(true)' },
})
export class NewsCard {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly id = `nc-${++seq}`;

  readonly news = input.required<NewsSummary>();
  readonly admin = input(false);
  readonly menu = input<NewsCardAction[]>([]);
  readonly priority = input(false);
  readonly action = output<string>();

  protected readonly menuOpen = signal(false);
  protected readonly date = computed(() => shortDate(displayDate(this.news())));
  protected readonly iso = computed(() => displayDate(this.news()));
  protected readonly status = computed(() => effectiveStatus(this.news()));
  protected readonly author = computed(() => authorName(this.news().auteur));
  protected readonly statusText = computed(() => {
    const n = this.news();
    const s = this.status();
    return s === 'PROGRAMMEE' && n.datePublication ? `Programmée le ${dateTime(n.datePublication)}` : STATUS_LABEL[s];
  });

  protected emit(key: string): void {
    this.menuOpen.set(false);
    this.action.emit(key);
  }

  protected toggleMenu(): void {
    this.menuOpen.update(v => !v);
    if (this.menuOpen()) {
      queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('.menu [role="menuitem"]')?.focus());
    }
  }

  protected onMenuKey(e: KeyboardEvent): void {
    const items = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.menu [role="menuitem"]'));
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    items[(next + items.length) % items.length]?.focus();
  }

  protected closeMenu(restoreFocus = false): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    if (restoreFocus) this.host.nativeElement.querySelector<HTMLElement>('.more')?.focus();
  }

  protected onDocumentClick(e: MouseEvent): void {
    if (this.menuOpen() && !this.host.nativeElement.querySelector('.actions')?.contains(e.target as Node)) this.menuOpen.set(false);
  }
}
