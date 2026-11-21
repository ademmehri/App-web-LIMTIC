import {
  ChangeDetectorRef, Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { News } from '../models/moderator.model';
import { PublicationResponse } from '../models/publication.model';
import { AccueilService } from '../services/accueil-service';
import { HomeDataService } from '../services/home-data.service';
import { I18nService } from '../i18n/i18n.service';

import { Navbar } from '../navbar/navbar';
import { SiteFooter } from '../site-footer/site-footer';
import { HomeHero } from '../home-hero/home-hero';
import { PartnersStrip } from '../partners-strip/partners-strip';
import { Chatbot } from '../chatbot/chatbot';
import { RevealDirective } from '../shared/reveal.directive';
import { AxisService } from '../services/axis.service';
import { AxesOverview } from '../models/axis.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../researchers/loadable';
import { AxesIntro } from '../axes/axes-intro/axes-intro';
import { AxisGrid } from '../axes/axis-grid/axis-grid';
import { HomeEventsSection } from '../events/home-events-section/home-events-section';
import { HomeAboutSection } from '../laboratory/home-about-section/home-about-section';
import { HomeProjectsSection } from '../projects/home-projects-section/home-projects-section';

/** Nombre d'axes présentés sur l'accueil ; les suivants sont sur /axes. */
const HOME_AXES = 6;

@Component({
  selector: 'app-homepage',
  standalone: true,
  imports: [RouterLink, Navbar, SiteFooter, HomeHero, PartnersStrip, Chatbot, RevealDirective, AxesIntro, AxisGrid, HomeEventsSection, HomeProjectsSection, HomeAboutSection],
  templateUrl: './homepage.html',
  styleUrl: './homepage.css',
})
export class Homepage implements OnInit, OnDestroy {
  private readonly accueilService = inject(AccueilService);
  private readonly homeData = inject(HomeDataService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly i18n = inject(I18nService);

  /** Publications publiées : un seul appel partagé entre le hero et la section « récentes » */
  readonly publications$: Observable<PublicationResponse[]> = this.homeData.publications();

  // ── Axes de recherche (6 premiers, dans l'ordre défini par l'administration) ──
  protected readonly axesState = toSignal(inject(AxisService).list().pipe(toLoadable()), {
    initialValue: LOADING as Loadable<AxesOverview>,
  });
  protected readonly axesOverview = computed(() => dataOr(this.axesState(), null as AxesOverview | null));
  protected readonly homeAxes = computed(() => this.axesOverview()?.axes.slice(0, HOME_AXES) ?? []);
  protected readonly moreAxes = computed(() => (this.axesOverview()?.axes.length ?? 0) > HOME_AXES);

  // ── Actualités ───────────────────────────────────
  newsList: News[] = [];
  newsLoading = false;
  newsError   = false;
  currentIndex = 0;
  readonly autoPlayDuration = 6000;
  private autoPlayTimer: ReturnType<typeof setInterval> | undefined;
  private autoPlayPaused = false;

  // ── Publications récentes ────────────────────────
  publications: PublicationResponse[] = [];
  pubLoading = false;
  pubError   = false;

  ngOnInit(): void {
    this.loadNews();
    this.loadPublications();
  }

  ngOnDestroy(): void {
    clearInterval(this.autoPlayTimer);
  }

  // ── Actualités ───────────────────────────────────
  loadNews(): void {
    this.newsLoading = true;
    this.newsError   = false;
    this.accueilService.getNews().subscribe({
      next: data => {
        this.newsList = data.filter(n => n.published);
        this.currentIndex = 0;
        this.newsLoading = false;
        this.cdr.markForCheck();
        this.startAutoPlay();
      },
      error: () => {
        this.newsError = true;
        this.newsLoading = false;
        this.cdr.markForCheck();
      },
    });
  }

  get currentNews(): News | null {
    return this.newsList[this.currentIndex] ?? null;
  }

  goToNews(index: number): void {
    this.currentIndex = index;
    this.resetAutoPlay();
  }

  nextNews(): void {
    if (this.currentIndex < this.newsList.length - 1) { this.currentIndex++; this.resetAutoPlay(); }
  }

  prevNews(): void {
    if (this.currentIndex > 0) { this.currentIndex--; this.resetAutoPlay(); }
  }

  /** Pause du défilement auto au survol / focus (WCAG 2.2.2) */
  pauseAutoPlay(paused: boolean): void {
    this.autoPlayPaused = paused;
  }

  private startAutoPlay(): void {
    clearInterval(this.autoPlayTimer);
    if (!this.isBrowser || this.newsList.length < 2) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    this.autoPlayTimer = setInterval(() => {
      if (this.autoPlayPaused) return;
      this.currentIndex = (this.currentIndex + 1) % this.newsList.length;
      this.cdr.detectChanges();
    }, this.autoPlayDuration);
  }

  private resetAutoPlay(): void {
    this.startAutoPlay();
  }

  // ── Publications ─────────────────────────────────
  loadPublications(): void {
    this.pubLoading = true;
    this.pubError   = false;
    this.publications$.subscribe({
      next: data => {
        this.publications = [...data]
          .sort((a, b) => (b.dateCreation ?? '').localeCompare(a.dateCreation ?? ''))
          .slice(0, 4);
        this.pubLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.pubError   = true;
        this.pubLoading = false;
        this.cdr.markForCheck();
      },
    });
  }

  // ── Helpers ──────────────────────────────────────
  getTypeLabel(type: string): string {
    return this.i18n.t().home.news.types[type] ?? type;
  }

  getExcerpt(content: string, max = 120): string {
    if (!content) return '';
    return content.length > max ? content.slice(0, max).trimEnd() + '…' : content;
  }

  getInitials(prenom?: string, nom?: string): string {
    return ((prenom?.[0] ?? '') + (nom?.[0] ?? '')).toUpperCase() || '?';
  }

  getInitialsFromFullName(fullName?: string): string {
    const parts = fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
    if (parts.length === 0) return '?';
    return parts.slice(0, 2).map(p => p[0].toUpperCase()).join('');
  }

  formatDate(iso?: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      day: 'numeric', month: 'short', year: 'numeric',
    }).format(d);
  }
}
