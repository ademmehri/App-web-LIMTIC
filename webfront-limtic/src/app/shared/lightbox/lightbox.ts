import {
  ChangeDetectionStrategy, Component, ElementRef, OnInit, afterNextRender, computed, input, output, signal, viewChild,
} from '@angular/core';
import { Icon } from '../icon/icon';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { AxisGalleryItem } from '../../models/axis.model';

/**
 * Visionneuse plein écran (<dialog> modal : focus piégé, Échap pour fermer).
 * Flèches gauche/droite pour naviguer ; compteur « 3 / 24 ».
 */
@Component({
  selector: 'app-lightbox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, AxisImage],
  template: `
    <dialog #dialog class="lb" aria-label="Visionneuse de photos" (close)="closed.emit()" (keydown)="onKeydown($event)"
            (click)="onBackdrop($event)">
      @if (current(); as c) {
        <div class="lb__stage">
          <app-axis-image [src]="c.url" [alt]="c.alt" fit="contain" sizes="100vw" />
        </div>
        <div class="lb__bar">
          <p class="lb__caption" aria-live="polite">
            <span class="lb__count">{{ index() + 1 }} / {{ items().length }}</span>
            <strong>{{ c.titre }}</strong>@if (c.legende) { — {{ c.legende }} }
          </p>
          <button type="button" class="lb__close" aria-label="Fermer la visionneuse" (click)="dialog.close()">
            <app-icon name="close" [size]="20" />
          </button>
        </div>
        @if (items().length > 1) {
          <button type="button" class="lb__arrow lb__arrow--prev" aria-label="Photo précédente" (click)="go(-1)"><app-icon name="back" [size]="22" /></button>
          <button type="button" class="lb__arrow lb__arrow--next" aria-label="Photo suivante" (click)="go(1)"><app-icon name="arrow" [size]="22" /></button>
        }
      }
    </dialog>
  `,
  styleUrl: './lightbox.css',
})
export class Lightbox implements OnInit {
  readonly items = input.required<AxisGalleryItem[]>();
  readonly start = input(0);
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly index = signal(0);
  protected readonly current = computed(() => this.items()[this.index()]);

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  ngOnInit(): void {
    this.index.set(this.start());
  }

  protected go(delta: number): void {
    const n = this.items().length;
    this.index.update(i => (i + delta + n) % n);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') this.go(1);
    else if (event.key === 'ArrowLeft') this.go(-1);
    else return;
    event.preventDefault();
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.dialog().nativeElement.close();
  }
}
