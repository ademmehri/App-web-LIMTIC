import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, input, output, signal,
} from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';

let seq = 0;

/**
 * Panneau latéral droit (≈ 560 px). Contenu projeté ; pied : `<div panel-footer>`.
 * `dirty` protège la fermeture : une confirmation est demandée avant d'abandonner.
 */
@Component({
  selector: 'app-side-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ConfirmDialog],
  templateUrl: './side-panel.html',
  styleUrl: './side-panel.css',
})
export class SidePanel implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly previous = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  protected readonly id = `sp-${++seq}`;

  readonly heading = input.required<string>();
  readonly subtitle = input('');
  readonly dirty = input(false);
  readonly busy = input(false);
  readonly wide = input(false);

  readonly closed = output<void>();

  protected readonly confirmDiscard = signal(false);

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector<HTMLElement>('.panel__body');
    const first = body?.querySelector<HTMLElement>('input:not([type="hidden"]):not([disabled]), select, textarea, button');
    (first ?? this.host.nativeElement.querySelector<HTMLElement>('.panel__close'))?.focus();
  }

  ngOnDestroy(): void {
    this.previous?.focus?.();
  }

  requestClose(): void {
    if (this.busy()) return;
    if (this.dirty()) this.confirmDiscard.set(true);
    else this.closed.emit();
  }

  protected discard(): void {
    this.confirmDiscard.set(false);
    this.closed.emit();
  }

  protected onKeydown(e: KeyboardEvent): void {
    if (this.confirmDiscard()) return;
    if (e.key === 'Escape') { e.stopPropagation(); this.requestClose(); return; }
    if (e.key !== 'Tab') return;
    const list = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(
      '.panel a[href], .panel button:not([disabled]), .panel input:not([disabled]):not([type="hidden"]), .panel select:not([disabled]), .panel textarea:not([disabled]), .panel [tabindex="0"]'));
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}
