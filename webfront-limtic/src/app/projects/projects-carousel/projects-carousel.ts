import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, PLATFORM_ID, afterNextRender, effect, inject, input, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';

import { ResearchProject } from '../../models/project.model';
import { Icon } from '../../shared/icon/icon';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { ProjectStatusPill } from '../project-status/project-status';
import { statusOf, years } from '../project-utils';

/**
 * Carrousel horizontal de cartes-images (accueil) : accroche des cartes, flèches,
 * flèches du clavier entre les cartes et glisser au doigt (défilement natif).
 */
@Component({
  selector: 'app-projects-carousel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage, ProjectStatusPill],
  templateUrl: './projects-carousel.html',
  styleUrls: ['./projects-carousel.css', './projects-carousel-card.css'],
})
export class ProjectsCarousel {
  readonly projects = input.required<ResearchProject[]>();
  readonly loading = input(false);
  readonly now = input.required<Date>();
  /** Identifiant du titre de la section (nom accessible du carrousel). */
  readonly labelledBy = input<string | null>(null);

  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  private readonly injector = inject(Injector);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly canPrev = signal(false);
  protected readonly canNext = signal(false);
  protected readonly statusOf = statusOf;
  protected readonly years = years;

  constructor() {
    effect(() => {
      this.projects();
      if (!this.isBrowser) return;
      afterNextRender(() => this.update(), { injector: this.injector });
    });
  }

  protected scrollBy(direction: 1 | -1): void {
    const el = this.track()?.nativeElement;
    const card = el?.querySelector<HTMLElement>('.slide');
    if (!el || !card) return;
    const step = card.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0');
    el.scrollBy({ left: direction * step * Math.max(1, Math.floor(el.clientWidth / step)), behavior: this.behavior() });
  }

  /** Flèches gauche/droite, Début/Fin : déplacent le focus d'une carte à l'autre. */
  protected onKey(event: KeyboardEvent): void {
    const links = [...(this.track()?.nativeElement.querySelectorAll<HTMLElement>('.slide__link') ?? [])];
    const i = links.indexOf(event.target as HTMLElement);
    if (i < 0) return;
    const next = event.key === 'ArrowRight' ? i + 1 : event.key === 'ArrowLeft' ? i - 1
      : event.key === 'Home' ? 0 : event.key === 'End' ? links.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const target = links[Math.max(0, Math.min(links.length - 1, next))];
    target.focus({ preventScroll: true });
    target.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: this.behavior() });
  }

  protected update(): void {
    const el = this.track()?.nativeElement;
    if (!el) return;
    this.canPrev.set(el.scrollLeft > 4);
    this.canNext.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }

  private behavior(): ScrollBehavior {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
}
