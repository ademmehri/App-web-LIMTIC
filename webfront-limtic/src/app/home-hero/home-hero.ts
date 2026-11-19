import {
  ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, OnInit, PLATFORM_ID,
  afterNextRender, inject, input, signal,
} from '@angular/core';
import { IMAGE_LOADER, ImageLoaderConfig, NgOptimizedImage, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { I18nService } from '../i18n/i18n.service';
import { HeroHighlight, HomeDataService, KeyFigures } from '../services/home-data.service';
import { PublicationResponse } from '../models/publication.model';
import { RESEARCHERS_LINK } from '../data/site-links';
import { HERO_SLIDES } from '../data/hero-slides';

type FigureKey = keyof KeyFigures;

/** Durée d'affichage d'une image ; doit rester égale à --slide-duration dans home-hero-slides.css. */
const SLIDE_DURATION_MS = 7000;

/** Les photos existent en 1280 et 1920 px : `${src}-1280.webp`, `${src}-1920.webp`. */
export function heroImageLoader({ src, width }: ImageLoaderConfig): string {
  return `${src}-${width && width <= 1280 ? 1280 : 1920}.webp`;
}

@Component({
  selector: 'app-home-hero',
  standalone: true,
  imports: [NgOptimizedImage, RouterLink],
  templateUrl: './home-hero.html',
  styleUrls: ['./home-hero.css', './home-hero-slides.css'],
  providers: [{ provide: IMAGE_LOADER, useValue: heroImageLoader }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeHero implements OnInit {
  /** Flux des publications publiées, partagé avec la page d'accueil */
  readonly publications = input.required<Observable<PublicationResponse[]>>();

  protected readonly i18n = inject(I18nService);
  private readonly data = inject(HomeDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly researchersLink = RESEARCHERS_LINK;

  protected readonly figureKeys: FigureKey[] = ['chercheurs', 'publications', 'doctorants', 'projets'];
  protected readonly figuresLoading = signal(true);
  protected readonly figures = signal<KeyFigures | null>(null);
  protected readonly displayed = signal<Record<FigureKey, number>>({
    chercheurs: 0, publications: 0, doctorants: 0, projets: 0,
  });

  protected readonly highlightLoading = signal(true);
  protected readonly highlight = signal<HeroHighlight | null>(null);

  // ── Diaporama de fond ────────────────────────────────────────────────
  protected readonly slides = HERO_SLIDES;
  protected readonly current = signal(0);
  protected readonly previous = signal<number | null>(null);
  protected readonly secondarySlidesReady = signal(false);
  protected readonly autoplay = signal(false);
  protected readonly paused = signal(false);
  protected readonly userPaused = signal(false);

  private hovered = false;
  private tabHidden = false;
  private offscreen = false;
  private slideTimer: ReturnType<typeof setTimeout> | null = null;
  private slideStartedAt = 0;
  private slideRemaining = SLIDE_DURATION_MS;
  private rafId: number | null = null;

  constructor() {
    // Les images 2..n et les minuteries ne démarrent que dans le navigateur, après le 1er rendu
    afterNextRender(() => this.startSlideshow());
  }

  ngOnInit(): void {
    const pubs$ = this.publications();

    const figSub = this.data.keyFigures(pubs$).subscribe(figs => {
      this.figures.set(figs);
      this.figuresLoading.set(false);
      this.animateCount(figs);
    });

    const hlSub = this.data.highlight(pubs$).subscribe(hl => {
      this.highlight.set(hl);
      this.highlightLoading.set(false);
    });

    this.destroyRef.onDestroy(() => {
      figSub.unsubscribe();
      hlSub.unsubscribe();
      this.clearSlideTimer();
      if (this.rafId !== null && this.isBrowser) cancelAnimationFrame(this.rafId);
    });
  }

  // ── Diaporama : navigation ───────────────────────────────────────────

  protected goTo(index: number): void {
    if (index === this.current()) return;
    this.previous.set(this.current());
    this.current.set(index);
    this.slideRemaining = SLIDE_DURATION_MS;
    this.clearSlideTimer();
    if (this.autoplay() && !this.paused()) this.scheduleNext(SLIDE_DURATION_MS);
  }

  protected toggleUserPause(): void {
    this.userPaused.update(value => !value);
    this.updatePlayback();
  }

  protected setHovered(value: boolean): void {
    this.hovered = value;
    this.updatePlayback();
  }

  protected slideLabel(index: number): string {
    return this.i18n.t().hero.slides.goTo(index + 1, this.slides.length, this.slides[index].caption);
  }

  private startSlideshow(): void {
    this.secondarySlidesReady.set(true);

    const win = this.doc.defaultView;
    const reducedMotion = win?.matchMedia('(prefers-reduced-motion: reduce)').matches ?? true;
    if (reducedMotion || this.slides.length < 2) return;

    this.autoplay.set(true);
    this.scheduleNext(SLIDE_DURATION_MS);

    const onVisibility = () => {
      this.tabHidden = this.doc.visibilityState === 'hidden';
      this.updatePlayback();
    };
    this.doc.addEventListener('visibilitychange', onVisibility);

    const observer = new IntersectionObserver(([entry]) => {
      this.offscreen = !entry.isIntersecting;
      this.updatePlayback();
    }, { threshold: 0.2 });
    observer.observe(this.host.nativeElement);

    this.destroyRef.onDestroy(() => {
      this.doc.removeEventListener('visibilitychange', onVisibility);
      observer.disconnect();
    });
  }

  /** Met en pause ou relance le minuteur en conservant le temps restant de l'image en cours. */
  private updatePlayback(): void {
    if (!this.autoplay()) return;
    const shouldPause = this.hovered || this.tabHidden || this.offscreen || this.userPaused();

    if (shouldPause && !this.paused()) {
      this.slideRemaining = Math.max(0, this.slideRemaining - (performance.now() - this.slideStartedAt));
      this.clearSlideTimer();
      this.paused.set(true);
    } else if (!shouldPause && this.paused()) {
      this.paused.set(false);
      this.scheduleNext(this.slideRemaining);
    }
  }

  private scheduleNext(delay: number): void {
    this.slideStartedAt = performance.now();
    this.slideRemaining = delay;
    this.slideTimer = setTimeout(() => {
      this.goTo((this.current() + 1) % this.slides.length);
    }, delay);
  }

  private clearSlideTimer(): void {
    if (this.slideTimer !== null) {
      clearTimeout(this.slideTimer);
      this.slideTimer = null;
    }
  }

  // ── Chiffres clés & contenu à la une ─────────────────────────────────

  protected formatNumber(n: number): string {
    return new Intl.NumberFormat(this.i18n.locale()).format(n);
  }

  protected formatDate(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      day: 'numeric', month: 'long', year: 'numeric',
    }).format(d);
  }

  /** Comptage animé (navigateur uniquement, désactivé si prefers-reduced-motion). */
  private animateCount(target: KeyFigures): void {
    const final = {
      chercheurs: target.chercheurs ?? 0,
      publications: target.publications ?? 0,
      doctorants: target.doctorants ?? 0,
      projets: target.projets ?? 0,
    };

    const reduceMotion = this.isBrowser
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!this.isBrowser || reduceMotion) {
      this.displayed.set(final);
      return;
    }

    const duration = 1400;
    const start = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 3); // easeOutCubic

    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const k = ease(p);
      this.displayed.set({
        chercheurs: Math.round(final.chercheurs * k),
        publications: Math.round(final.publications * k),
        doctorants: Math.round(final.doctorants * k),
        projets: Math.round(final.projets * k),
      });
      this.rafId = p < 1 ? requestAnimationFrame(step) : null;
    };
    this.rafId = requestAnimationFrame(step);
  }
}
