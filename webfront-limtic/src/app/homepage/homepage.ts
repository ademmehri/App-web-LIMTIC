import { ChangeDetectorRef, Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { PublicationResponse } from '../models/publication.model';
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
import { HomeNewsSection } from '../news/home-news-section/home-news-section';

/** Nombre d'axes présentés sur l'accueil ; les suivants sont sur /axes. */
const HOME_AXES = 6;

@Component({
  selector: 'app-homepage',
  standalone: true,
  imports: [RouterLink, Navbar, SiteFooter, HomeHero, PartnersStrip, Chatbot, RevealDirective, AxesIntro, AxisGrid, HomeNewsSection, HomeEventsSection, HomeProjectsSection, HomeAboutSection],
  templateUrl: './homepage.html',
  styleUrl: './homepage.css',
})
export class Homepage implements OnInit {
  private readonly homeData = inject(HomeDataService);
  private readonly cdr = inject(ChangeDetectorRef);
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

  // ── Publications récentes ────────────────────────
  publications: PublicationResponse[] = [];
  pubLoading = false;
  pubError   = false;

  ngOnInit(): void {
    this.loadPublications();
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
  getExcerpt(content: string, max = 120): string {
    if (!content) return '';
    return content.length > max ? content.slice(0, max).trimEnd() + '…' : content;
  }

  getInitialsFromFullName(fullName?: string): string {
    const parts = fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
    if (parts.length === 0) return '?';
    return parts.slice(0, 2).map(p => p[0].toUpperCase()).join('');
  }
}
