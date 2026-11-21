import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output } from '@angular/core';

import { ContactMessage } from '../../../models/event.model';
import { MessageListItem } from '../message-list-item/message-list-item';

/**
 * Liste des messages (`listbox`) : ↑ / ↓ passent d'un message à l'autre et l'ouvrent,
 * Espace coche le message pour une action groupée, Entrée l'ouvre.
 */
@Component({
  selector: 'app-message-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MessageListItem],
  template: `
    @if (messages() === null) {
      <ul class="sk" aria-hidden="true">
        @for (i of [1, 2, 3, 4, 5]; track i) {
          <li class="sk__item"><span class="bo-skeleton sk__a"></span><span class="sk__lines"><span class="bo-skeleton"></span><span class="bo-skeleton"></span><span class="bo-skeleton"></span></span></li>
        }
      </ul>
      <p class="visually-hidden" role="status">Chargement des messages</p>
    } @else if (!messages()!.length) {
      <ng-content select="[list-empty]" />
    } @else {
      <div class="list" role="listbox" [attr.aria-label]="label()" aria-multiselectable="false"
           [attr.aria-activedescendant]="openedId() ? 'msg-' + openedId() : null" tabindex="0" (keydown)="onKey($event)">
        @for (m of messages(); track m.id) {
          <app-message-list-item [message]="m" [opened]="m.id === openedId()" [checked]="checked().has(m.id)" [selecting]="checked().size > 0"
                                 (click)="open.emit(m.id)" (toggle)="toggle.emit(m.id)" />
        }
      </div>
    }
  `,
  styleUrl: './message-list.css',
})
export class MessageList {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** `null` : chargement. */
  readonly messages = input<ContactMessage[] | null>(null);
  readonly openedId = input<number | null>(null);
  readonly checked = input<ReadonlySet<number>>(new Set());
  readonly label = input('Messages');

  readonly open = output<number>();
  readonly toggle = output<number>();

  private readonly ids = computed(() => (this.messages() ?? []).map(m => m.id));

  protected onKey(e: KeyboardEvent): void {
    const ids = this.ids();
    if (!ids.length) return;
    const i = ids.indexOf(this.openedId() ?? -1);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? Math.min(ids.length - 1, i + 1) : Math.max(0, i < 0 ? 0 : i - 1);
      this.open.emit(ids[next]);
      this.reveal(ids[next]);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const id = e.key === 'Home' ? ids[0] : ids[ids.length - 1];
      this.open.emit(id);
      this.reveal(id);
    } else if (e.key === ' ' && i >= 0) {
      e.preventDefault();
      this.toggle.emit(ids[i]);
    } else if (e.key === 'Enter' && i < 0) {
      this.open.emit(ids[0]);
    }
  }

  /** Garde le message actif visible pendant la navigation au clavier. */
  reveal(id: number): void {
    queueMicrotask(() => this.host.nativeElement.querySelector(`#msg-${id}`)?.scrollIntoView({ block: 'nearest' }));
  }

  focus(): void {
    this.host.nativeElement.querySelector<HTMLElement>('.list')?.focus();
  }
}
