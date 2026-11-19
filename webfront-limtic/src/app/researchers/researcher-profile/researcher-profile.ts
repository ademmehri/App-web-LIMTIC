import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, PLATFORM_ID, afterNextRender, computed,
  effect, inject, signal, viewChild, viewChildren,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, combineLatest, distinctUntilChanged, map, switchMap, tap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { Icon } from '../../shared/icon/icon';
import { ResearcherService } from '../../services/researcher.service';
import { ResearcherProfile, ResearcherProject, ResearcherPublication } from '../../models/researcher.model';
import { ResearcherAvatar } from '../researcher-avatar/researcher-avatar';
import { ProfilePublications } from '../profile-publications/profile-publications';
import { SupervisionsTab } from '../supervisions/supervisions-tab/supervisions-tab';
import { SupervisionStats } from '../supervisions/supervision-stats/supervision-stats';
import { PublicationsByYearChart } from '../publications-by-year-chart/publications-by-year-chart';
import { BrowserActions } from '../browser-actions';
import { toBibtexFile } from '../citation';
import { LOADING, Loadable, dataOr, toLoadable } from '../loadable';
import { academicLinks } from '../academic-links';
import { STATUS_LABELS, fullName, gradeLabel, honorific, yearOf } from '../researcher-labels';

type TabId = 'publications' | 'encadrements' | 'projets' | 'a-propos';
type Section = 'profile' | 'publications' | 'supervisions' | 'projects' | 'coauthors';

const TABS: { id: TabId; label: string }[] = [
  { id: 'publications', label: 'Publications' },
  { id: 'encadrements', label: 'Encadrements' },
  { id: 'projets', label: 'Projets' },
  { id: 'a-propos', label: 'À propos' },
];
const BIO_PREVIEW_CHARS = 240;
const COAUTHORS_PREVIEW = 5;

@Component({
  selector: 'app-researcher-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Navbar, FooterComponent, Icon, ResearcherAvatar, ProfilePublications, SupervisionsTab, SupervisionStats,
    PublicationsByYearChart,
  ],
  templateUrl: './researcher-profile.html',
  styleUrls: ['./researcher-profile.css', './researcher-profile-tabs.css', './researcher-profile-side.css'],
})
export class ResearcherProfilePage {
  private readonly service = inject(ResearcherService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly actions = inject(BrowserActions);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly injector = inject(Injector);

  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');
  private readonly aside = viewChild<ElementRef<HTMLElement>>('aside');

  protected readonly tabs = TABS;
  protected readonly bioExpanded = signal(false);
  protected readonly coauthorsExpanded = signal(false);
  protected readonly emailCopied = signal(false);
  protected readonly asideSticky = signal(false);

  protected readonly slug = toSignal(
    this.route.paramMap.pipe(map(p => p.get('slug') ?? ''), distinctUntilChanged()),
    { initialValue: '' },
  );
  private readonly slug$ = toObservable(this.slug);
  private readonly reloads = signal<Record<Section, number>>({
    profile: 0, publications: 0, supervisions: 0, projects: 0, coauthors: 0,
  });

  protected readonly profile = this.load('profile', s => this.service.profile(s).pipe(tap(p => this.setSeo(p))));
  protected readonly publications = this.load('publications', s => this.service.publications(s));
  protected readonly supervisions = this.load('supervisions', s => this.service.supervisions(s));
  protected readonly projects = this.load('projects', s => this.service.projects(s));
  protected readonly coauthors = this.load('coauthors', s => this.service.coAuthors(s));

  protected readonly activeTab = toSignal(
    this.route.queryParamMap.pipe(map(p => {
      const t = p.get('onglet');
      return TABS.some(x => x.id === t) ? (t as TabId) : 'publications';
    })),
    { initialValue: 'publications' as TabId },
  );

  // ── Dérivés du profil ─────────────────────────────────────────────
  protected readonly data = computed(() => dataOr(this.profile(), null as ResearcherProfile | null));
  protected readonly notFound = computed(() => {
    const p = this.profile();
    return p.status === 'error' && p.notFound;
  });
  protected readonly projectList = computed(() => dataOr(this.projects(), [] as ResearcherProject[]));
  protected readonly displayName = computed(() => {
    const p = this.data();
    if (!p) return '';
    const h = honorific(p.grade);
    return h ? `${h} ${fullName(p)}` : fullName(p);
  });
  protected readonly position = computed(() => {
    const p = this.data();
    if (!p) return '';
    return p.statut === 'ACTIF' ? gradeLabel(p.grade) : `${gradeLabel(p.grade)} · ${STATUS_LABELS[p.statut]}`;
  });
  protected readonly bioIsLong = computed(() => (this.data()?.biographie?.length ?? 0) > BIO_PREVIEW_CHARS);
  protected readonly headerLinks = computed(() => {
    const p = this.data();
    return p ? academicLinks(p.liens, ['googleScholar', 'orcid', 'researchGate']) : [];
  });
  protected readonly allLinks = computed(() => {
    const p = this.data();
    return p ? academicLinks(p.liens).filter(l => l.key !== 'email') : [];
  });
  protected readonly figures = computed(() => {
    const s = this.data()?.stats;
    return [
      { label: 'Publications', value: s?.publications ?? null },
      { label: 'Doctorants encadrés', value: s?.doctorantsEncadres ?? null },
      { label: 'Projets', value: s?.projets ?? null },
    ];
  });

  protected readonly pubList = computed(() => dataOr(this.publications(), [] as ResearcherPublication[]));
  protected readonly recentPublications = computed(() =>
    [...this.pubList()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3));
  protected readonly visibleCoauthors = computed(() => {
    const list = dataOr(this.coauthors(), []);
    return this.coauthorsExpanded() ? list : list.slice(0, COAUTHORS_PREVIEW);
  });
  protected readonly hasMoreCoauthors = computed(() =>
    !this.coauthorsExpanded() && dataOr(this.coauthors(), []).length > COAUTHORS_PREVIEW);

  protected readonly gradeLabel = gradeLabel;
  protected readonly yearOf = yearOf;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => this.watchAsideHeight(destroyRef));
  }

  // ── Onglets (motif ARIA tablist, activation automatique) ──────────
  protected selectTab(id: TabId): void {
    this.router.navigate([], {
      relativeTo: this.route,
      // les filtres propres à un onglet (vue, type, rôle, année) ne le suivent pas
      queryParams: { onglet: id === 'publications' ? null : id, vue: null, type: null, role: null, annee: null, tri: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected onTabKeydown(event: KeyboardEvent, index: number): void {
    const last = TABS.length - 1;
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = (next + TABS.length) % TABS.length;
    this.selectTab(TABS[target].id);
    this.tabButtons()[target]?.nativeElement.focus();
  }

  // ── Actions ───────────────────────────────────────────────────────
  protected async copyEmail(email: string): Promise<void> {
    if (await this.actions.copy(email)) {
      this.emailCopied.set(true);
      setTimeout(() => this.emailCopied.set(false), 2500);
    }
  }

  protected exportBibtex(): void {
    const list = this.pubList();
    if (!list.length) return;
    this.actions.download(`${this.slug()}-publications.bib`, toBibtexFile(list), 'application/x-bibtex');
  }

  protected retry(section: Section): void {
    this.reloads.update(r => ({ ...r, [section]: r[section] + 1 }));
  }

  // ── Chargement & SEO ──────────────────────────────────────────────
  private load<T>(section: Section, fetch: (slug: string) => Observable<T>) {
    const trigger$ = toObservable(computed(() => this.reloads()[section]));
    return toSignal(
      combineLatest([this.slug$, trigger$]).pipe(
        switchMap(([slug]) => fetch(slug).pipe(toLoadable())),
      ),
      { initialValue: LOADING as Loadable<T> },
    );
  }

  private setSeo(p: ResearcherProfile): void {
    const h = honorific(p.grade);
    this.title.setTitle(`${h ? h + ' ' : ''}${fullName(p)} — LIMTIC`);
    const bio = p.biographie?.trim();
    const axes = p.axes.map(a => a.nom.toLowerCase()).join(', ');
    this.meta.updateTag({
      name: 'description',
      content: bio
        ? bio.slice(0, 155).replace(/\s+\S*$/, '') + '…'
        : `${fullName(p)}, ${gradeLabel(p.grade).toLowerCase()} au LIMTIC${axes ? ' : ' + axes : ''}. Publications, encadrements et projets.`,
    });
  }

  /** La colonne latérale ne reste collée que si elle tient dans la fenêtre. */
  private watchAsideHeight(destroyRef: DestroyRef): void {
    if (!this.isBrowser || typeof ResizeObserver === 'undefined') return;
    const check = () => {
      const el = this.aside()?.nativeElement;
      this.asideSticky.set(!!el && el.offsetHeight + 120 < window.innerHeight);
    };
    const ro = new ResizeObserver(check);
    effect(() => {
      const el = this.aside()?.nativeElement;
      if (el) ro.observe(el);
    }, { injector: this.injector });
    window.addEventListener('resize', check);
    destroyRef.onDestroy(() => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    });
  }
}
