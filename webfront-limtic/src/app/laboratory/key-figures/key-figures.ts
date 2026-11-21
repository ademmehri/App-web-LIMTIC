import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, afterNextRender, computed, effect, inject, input, signal,
  untracked,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { LabFigureView } from '../lab-figures.service';

const DURATION = 1100;
const FORMAT = new Intl.NumberFormat('fr-FR');

/**
 * Chiffres clés sur une ligne. Un chiffre absent (`null`) est masqué. Comptage animé une seule
 * fois, à la première apparition ; rendu serveur et `prefers-reduced-motion` : valeurs finales.
 */
@Component({
  selector: 'app-key-figures',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (figures() === null) {
      <div class="row" aria-hidden="true">@for (i of [0, 1, 2, 3]; track i) { <span class="limtic-skeleton sk"></span> }</div>
    } @else if (visible().length) {
      <dl class="row" [class]="'row row--' + visible().length">
        @for (f of visible(); track f.key) {
          <div class="figure">
            <dt class="figure__label">{{ f.label }}</dt>
            <dd class="figure__value">{{ shown(f.value!) }}</dd>
          </div>
        }
      </dl>
    }
  `,
  styleUrl: './key-figures.css',
})
export class KeyFigures {
  /** `null` : chargement en cours. */
  readonly figures = input.required<LabFigureView[] | null>();
  /** Clés affichées, dans cet ordre (toutes si vide). */
  readonly keys = input<string[]>([]);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  /** Avancement du comptage, de 0 à 1 (1 au rendu serveur). */
  private readonly progress = signal(1);
  private started = false;
  private inView = false;

  protected readonly visible = computed(() => {
    const all = (this.figures() ?? []).filter(f => f.value !== null);
    const keys = this.keys();
    return keys.length ? keys.map(k => all.find(f => f.key === k)).filter((f): f is LabFigureView => !!f) : all;
  });

  constructor() {
    if (!this.isBrowser) return;
    let observer: IntersectionObserver | null = null;
    afterNextRender(() => {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') return;
      const r = this.host.nativeElement.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) return;
      this.progress.set(0);
      observer = new IntersectionObserver(entries => {
        this.inView = entries.some(e => e.isIntersecting);
        this.tryStart();
      }, { threshold: 0.4 });
      observer.observe(this.host.nativeElement);
    });
    effect(() => {
      this.visible();
      untracked(() => this.tryStart());
    });
    inject(DestroyRef).onDestroy(() => observer?.disconnect());
  }

  /** Démarre le comptage quand les chiffres sont chargés et visibles (une seule fois). */
  private tryStart(): void {
    if (this.started || !this.inView || !this.visible().length) return;
    this.started = true;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / DURATION);
      this.progress.set(1 - Math.pow(1 - p, 3));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  protected shown(value: number): string {
    return FORMAT.format(Math.round(value * this.progress()));
  }
}
