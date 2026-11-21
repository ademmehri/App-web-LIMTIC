import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone, PLATFORM_ID, afterNextRender, computed, inject, input, signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Grande phrase de présentation : au défilement, les mots passent du gris clair au vert très sombre,
 * l'un après l'autre. Rendu serveur et `prefers-reduced-motion` : texte entièrement foncé, sans effet.
 */
@Component({
  selector: 'app-about-statement',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="text" [class.is-animated]="animated()">
      @for (w of words(); track $index) {<span class="word" [class.is-lit]="$index < lit()">{{ w }}</span>{{ $last ? '' : ' ' }}}
    </p>
  `,
  styles: `
    :host { display: block; }
    .text {
      max-width: 900px;
      margin: 0 auto;
      color: var(--limtic-dark);
      font-size: clamp(1.375rem, 2.6vw, 1.875rem);
      font-weight: 400;
      line-height: 1.45;
      letter-spacing: -0.01em;
      text-align: center;
      text-wrap: pretty;
    }
    .is-animated .word { color: rgb(var(--limtic-dark-rgb) / 0.26); transition: color 0.25s ease; }
    .is-animated .word.is-lit { color: var(--limtic-dark); }
  `,
})
export class AboutStatement {
  readonly text = input.required<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly zone = inject(NgZone);
  protected readonly words = computed(() => this.text().trim().split(/\s+/).filter(Boolean));
  /** Nombre de mots « lus » ; tous au rendu serveur. */
  protected readonly lit = signal(Number.MAX_SAFE_INTEGER);
  protected readonly animated = signal(false);

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      let frame = 0;
      const update = () => {
        frame = 0;
        const r = this.host.nativeElement.getBoundingClientRect();
        const vh = window.innerHeight;
        const progress = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
        const n = Math.round(progress * this.words().length);
        if (n !== this.lit()) this.zone.run(() => this.lit.set(n));
      };
      const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
      this.animated.set(true);
      update();
      this.zone.runOutsideAngular(() => {
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
      });
      destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        cancelAnimationFrame(frame);
      });
    });
  }
}
