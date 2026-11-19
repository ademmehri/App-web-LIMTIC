import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, input, output,
} from '@angular/core';

import { Icon, IconName } from '../../../shared/icon/icon';

let seq = 0;

/** Fenêtre de confirmation (suppression, abandon…). Le contenu projeté s'insère avant les boutons. */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="bo-dialog-scrim" (click)="!busy() && cancel.emit()"></div>
    <div class="bo-dialog" role="alertdialog" aria-modal="true" [attr.aria-labelledby]="id + '-t'" [attr.aria-describedby]="id + '-m'"
         (keydown.escape)="!busy() && cancel.emit()" (keydown)="trap($event)">
      @if (icon()) {
        <span class="bo-dialog__icon" [class.is-neutral]="tone() !== 'danger'"><app-icon [name]="icon()!" [size]="20" /></span>
      }
      <h2 [id]="id + '-t'">{{ heading() }}</h2>
      <p [id]="id + '-m'">{{ message() }}</p>
      <ng-content />
      <div class="bo-dialog__actions">
        <button type="button" class="bo-btn" [disabled]="busy()" (click)="cancel.emit()">{{ cancelLabel() }}</button>
        <button type="button" class="bo-btn" [class.bo-btn--danger]="tone() === 'danger'" [class.bo-btn--primary]="tone() !== 'danger'"
                [disabled]="busy()" (click)="confirm.emit()">
          @if (busy()) { <span class="bo-spinner" aria-hidden="true"></span> }
          {{ confirmLabel() }}
        </button>
      </div>
    </div>
  `,
})
export class ConfirmDialog implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly previous = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  protected readonly id = `cd-${++seq}`;

  readonly heading = input.required<string>();
  readonly message = input('');
  readonly confirmLabel = input('Confirmer');
  readonly cancelLabel = input('Annuler');
  readonly tone = input<'danger' | 'primary'>('danger');
  readonly icon = input<IconName | null>('trash');
  readonly busy = input(false);

  readonly confirm = output<void>();
  readonly cancel = output<void>();

  ngAfterViewInit(): void {
    const focusables = this.focusables();
    (focusables.find(el => el.matches('textarea, input, select')) ?? focusables[0])?.focus();
  }

  ngOnDestroy(): void {
    this.previous?.focus?.();
  }

  protected trap(e: KeyboardEvent): void {
    if (e.key !== 'Tab') return;
    const list = this.focusables();
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  private focusables(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(
      '.bo-dialog button:not([disabled]), .bo-dialog textarea, .bo-dialog input, .bo-dialog select'));
  }
}
