import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, viewChildren } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { Icon } from '../../shared/icon/icon';
import { ProjectService } from '../../services/project.service';
import { ResearcherService } from '../../services/researcher.service';
import { ResearchProject } from '../../models/project.model';
import { ResearcherSummary } from '../../models/researcher.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { PublicationCard } from '../../researchers/publication-card/publication-card';
import { ProjectHero } from '../project-hero/project-hero';
import { FundingBanner } from '../funding-banner/funding-banner';
import { ProjectOverview } from '../project-overview/project-overview';
import { ProjectTimeline } from '../project-timeline/project-timeline';
import { ProjectPartners } from '../project-partners/project-partners';
import { ProjectCard } from '../project-card/project-card';
import { ProjectTeam } from '../project-team/project-team';
import { TYPE_LABEL, dateRange, isEuProgramme, plainText } from '../project-utils';

type TabId = 'vue-ensemble' | 'calendrier' | 'equipe' | 'partenaires' | 'publications';

/** Page d'un projet (/projets/:slug) : en-tête, financement, onglets dans l'URL, autres projets. */
@Component({
  selector: 'app-project-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Navbar, SiteFooter, Icon, PublicationCard, ProjectHero, FundingBanner, ProjectOverview, ProjectTimeline,
    ProjectPartners, ProjectCard, ProjectTeam,
  ],
  templateUrl: './project-page.html',
  styleUrls: ['./project-page.css', './project-page-tabs.css'],
})
export class ProjectPage {
  private readonly service = inject(ProjectService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  protected readonly now = new Date();

  private readonly slug = toSignal(
    this.route.paramMap.pipe(map(p => p.get('slug') ?? ''), distinctUntilChanged()),
    { initialValue: '' },
  );
  protected readonly state = toSignal(
    toObservable(this.slug).pipe(switchMap(s => this.service.get(s).pipe(tap(p => this.setSeo(p)), toLoadable()))),
    { initialValue: LOADING as Loadable<ResearchProject> },
  );
  protected readonly related = toSignal(
    toObservable(this.slug).pipe(switchMap(s => this.service.related(s).pipe(catchError(() => of([] as ResearchProject[]))))),
    { initialValue: [] as ResearchProject[] },
  );
  /** Fiches des chercheurs : cartes compactes de l'onglet Équipe. */
  protected readonly researchers = toSignal(
    inject(ResearcherService).list().pipe(catchError(() => of([] as ResearcherSummary[]))),
    { initialValue: [] as ResearcherSummary[] },
  );

  protected readonly project = computed(() => dataOr(this.state(), null as ResearchProject | null));
  protected readonly notFound = computed(() => {
    const s = this.state();
    return s.status === 'error' && s.notFound;
  });
  protected readonly funded = computed(() => {
    const p = this.project();
    return p?.programme && isEuProgramme(p.programme) ? p.programme : null;
  });

  /** Un onglet sans données n'est pas affiché. */
  protected readonly tabs = computed(() => {
    const p = this.project();
    if (!p) return [];
    const all: { id: TabId; label: string; count?: number; show: boolean }[] = [
      { id: 'vue-ensemble', label: 'Vue d’ensemble', show: true },
      { id: 'calendrier', label: 'Calendrier', show: p.lots.some(l => l.debut && l.fin) },
      { id: 'equipe', label: 'Équipe', count: (p.coordinateur ? 1 : 0) + p.membres.length + p.participantsExternes.length, show: !!p.coordinateur || p.membres.length > 0 || p.participantsExternes.length > 0 },
      { id: 'partenaires', label: 'Partenaires', count: p.partenaires.length, show: p.partenaires.length > 0 },
      { id: 'publications', label: 'Publications', count: p.publications.length, show: p.publications.length > 0 },
    ];
    return all.filter(t => t.show);
  });

  private readonly requested = toSignal(this.route.queryParamMap.pipe(map(q => q.get('onglet') ?? '')), {
    initialValue: this.route.snapshot.queryParamMap.get('onglet') ?? '',
  });
  protected readonly activeTab = computed<TabId>(() => {
    const t = this.tabs().find(x => x.id === this.requested());
    return t ? t.id : 'vue-ensemble';
  });

  protected selectTab(id: TabId): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { onglet: id === 'vue-ensemble' ? null : id },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected onTabKeydown(event: KeyboardEvent, index: number): void {
    const tabs = this.tabs();
    const last = tabs.length - 1;
    const next = ({ ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: last } as Record<string, number>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = (next + tabs.length) % tabs.length;
    this.selectTab(tabs[target].id);
    this.tabButtons()[target]?.nativeElement.focus();
  }

  private setSeo(p: ResearchProject): void {
    this.title.setTitle(`${p.acronyme ?? p.titre} — Projets du LIMTIC`);
    const lead = [p.type ? `Projet ${TYPE_LABEL[p.type].toLowerCase()}` : 'Projet de recherche', p.programme, dateRange(p).toLowerCase()]
      .filter(Boolean).join(', ');
    const text = `${p.acronyme ? p.acronyme + ' : ' : ''}${p.titre}. ${lead}. ${plainText(p.description)}`;
    this.meta.updateTag({ name: 'description', content: text.length > 158 ? text.slice(0, 155).replace(/\s+\S*$/, '') + '…' : text });
  }
}
