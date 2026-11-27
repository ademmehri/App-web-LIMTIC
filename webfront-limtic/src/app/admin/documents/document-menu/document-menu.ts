import {
  ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal,
} from '@angular/core';

import { Icon, IconName } from '../../../shared/icon/icon';

export interface MenuItem {
  key: string;
  label: string;
  icon: IconName;
  danger?: boolean;
  /** Raison affichée sous l'élément quand il est indisponible. */
  disabledReason?: string;
  separated?: boolean;
}

let seq = 0;

/** Menu « ⋯ » d'un document : navigation aux flèches, fermeture par Échap ou clic extérieur. */
@Component({
  selector: 'app-document-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <button type="button" class="trigger" [class.is-on-dark]="onMedia()" [attr.aria-label]="label()" aria-haspopup="menu"
            [attr.aria-expanded]="open()" [attr.aria-controls]="id" (click)="toggle($event)">
      <app-icon name="more" [size]="18" />
    </button>
    @if (open()) {
      <div class="menu" role="menu" [id]="id" [attr.aria-label]="label()" (keydown)="onKey($event)" (click)="$event.stopPropagation()">
        @for (item of items(); track item.key) {
          <button type="button" role="menuitem" class="menu__item" [class.is-danger]="item.danger" [class.is-separated]="item.separated"
                  [attr.aria-disabled]="item.disabledReason ? true : null" (click)="pick(item)">
            <app-icon [name]="item.icon" [size]="16" />
            <span class="menu__text">
              {{ item.label }}
              @if (item.disabledReason) { <small>{{ item.disabledReason }}</small> }
            </span>
          </button>
        }
      </div>
    }
  `,
  styleUrl: './document-menu.css',
  host: { '(document:click)': 'onDocClick($event)', '(document:keydown.escape)': 'close(true)' },
})
export class DocumentMenu {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly id = `dm-${++seq}`;

  readonly items = input.required<MenuItem[]>();
  readonly label = input('Plus d’actions');
  /** Bouton posé sur un aperçu : fond blanc translucide. */
  readonly onMedia = input(false);

  readonly choose = output<string>();

  protected readonly open = signal(false);

  protected toggle(e: Event): void {
    e.stopPropagation();
    this.open.update(v => !v);
    if (this.open()) queueMicrotask(() => this.buttons()[0]?.focus());
  }

  protected pick(item: MenuItem): void {
    if (item.disabledReason) return;
    this.close(true);
    this.choose.emit(item.key);
  }

  close(refocus = false): void {
    if (!this.open()) return;
    this.open.set(false);
    if (refocus) this.host.nativeElement.querySelector<HTMLElement>('.trigger')?.focus();
  }

  protected onDocClick(e: Event): void {
    if (!this.host.nativeElement.contains(e.target as Node)) this.close();
  }

  protected onKey(e: KeyboardEvent): void {
    const list = this.buttons();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : null;
    if (next === null) {
      if (e.key === 'Tab') this.close();
      return;
    }
    e.preventDefault();
    list[(next + list.length) % list.length]?.focus();
  }

  private buttons(): HTMLButtonElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.menu__item'));
  }
}
