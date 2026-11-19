import {
  ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChildren,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, combineLatest, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';

import { Navbar } from '../../../navbar/navbar';
import { FooterComponent } from '../../../footer/footer';
import { Icon } from '../../../shared/icon/icon';
import { ResearcherAvatar } from '../../../researchers/researcher-avatar/researcher-avatar';
import { ProfilePublications } from '../../../researchers/profile-publications/profile-publications';
import { LOADING, Loadable, dataOr, toLoadable } from '../../../researchers/loadable';
import { gradeLabel } from '../../../researchers/researcher-labels';
import { StudentService } from '../../../services/student.service';
import { Student, StudentProfile, StudentType, isDoctorant } from '../../../models/student.model';
import { WORDING, personName, subtitleOf } from '../../student-labels';
import { ROLE_LABEL, seoRole } from '../profile-labels';
import { StudentProfileHeader } from '../student-profile-header/student-profile-header';
import { ThesisSummaryCard } from '../thesis-summary-card/thesis-summary-card';
import { ProgressRingCard } from '../progress-ring-card/progress-ring-card';
import { SupervisorsCard } from '../supervisors-card/supervisors-card';
import { ThesisTimeline } from '../thesis-timeline/thesis-timeline';
import { StudentInfoCard } from '../student-info-card/student-info-card';
import { StudentDocuments } from '../student-documents/student-documents';

type TabId = 'apercu' | 'publications' | 'documents';
type Section = 'profile' | 'publications' | 'documents';

const TABS: { id: TabId; label: string }[] = [
  { id: 'apercu', label: 'Vue d’ensemble' },
  { id: 'publications', label: 'Publications' },
  { id: 'documents', label: 'Documents' },
];

/** Fiche publique d'un doctorant (/laboratoire/doctorants/:slug) ou d'un mastérien (/laboratoire/masteriens/:slug). */
@Component({
  selector: 'app-student-profile-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Navbar, FooterComponent, Icon, ResearcherAvatar, ProfilePublications, StudentProfileHeader,
    ThesisSummaryCard, ProgressRingCard, SupervisorsCard, ThesisTimeline, StudentInfoCard, StudentDocuments,
  ],
  templateUrl: './student-profile-page.html',
  // Même gabarit (grille, onglets, états) que le profil chercheur
  styleUrls: [
    '../../../researchers/researcher-profile/researcher-profile.css',
    '../../../researchers/researcher-profile/researcher-profile-tabs.css',
    './student-profile-page.css',
    './student-profile-side.css',
  ],
})
export class StudentProfilePage {
  private readonly service = inject(StudentService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  protected readonly type: StudentType = this.route.snapshot.data['type'] === 'masteriens' ? 'masteriens' : 'doctorants';
  protected readonly isThesis = this.type === 'doctorants';
  protected readonly wording = WORDING[this.type];
  protected readonly tabs = TABS;
  protected readonly today = new Date();
  protected readonly personName = personName;
  protected readonly gradeLabel = gradeLabel;
  protected readonly subtitleOf = subtitleOf;
  protected readonly roleLabel = ROLE_LABEL;

  protected readonly slug = toSignal(
    this.route.paramMap.pipe(map(p => p.get('slug') ?? ''), distinctUntilChanged()),
    { initialValue: '' },
  );
  private readonly slug$ = toObservable(this.slug);
  private readonly reloads = signal<Record<Section, number>>({ profile: 0, publications: 0, documents: 0 });

  protected readonly profile = this.load('profile', s => this.service.profile(this.type, s).pipe(tap(p => this.setSeo(p))));
  protected readonly publications = this.load('publications', s => this.service.publications(this.type, s));
  protected readonly documents = this.load('documents', s => this.service.documents(this.type, s));

  protected readonly activeTab = toSignal(
    this.route.queryParamMap.pipe(map(p => {
      const t = p.get('onglet');
      return TABS.some(x => x.id === t) ? (t as TabId) : 'apercu';
    })),
    { initialValue: 'apercu' as TabId },
  );

  protected readonly data = computed(() => dataOr(this.profile(), null as StudentProfile | null));
  protected readonly notFound = computed(() => {
    const p = this.profile();
    return p.status === 'error' && p.notFound;
  });
  protected readonly director = computed(() =>
    this.data()?.encadrants.find(e => e.role === 'DIRECTEUR' || e.role === 'ENCADRANT') ?? null);
  protected readonly docCount = computed(() => dataOr(this.documents(), []).length);

  /** Autres étudiants en cours du même axe (carte masquée s'il n'y en a pas). */
  protected readonly peers = toSignal(
    toObservable(computed(() => {
      const p = this.data();
      return p?.axe ? `${p.axe.slug}|${p.slug}` : '';
    })).pipe(
      distinctUntilChanged(),
      switchMap(key => {
        if (!key) return of([] as Student[]);
        const [axe, slug] = key.split('|');
        return this.service.peers(this.type, axe, slug).pipe(catchError(() => of([] as Student[])));
      }),
    ),
    { initialValue: [] as Student[] },
  );

  // ── Onglets (motif ARIA tablist, activation automatique) ──────────
  protected selectTab(id: TabId): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { onglet: id === 'apercu' ? null : id },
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

  protected retry(section: Section): void {
    this.reloads.update(r => ({ ...r, [section]: r[section] + 1 }));
  }

  private load<T>(section: Section, fetch: (slug: string) => Observable<T>) {
    const trigger$ = toObservable(computed(() => this.reloads()[section]));
    return toSignal(
      combineLatest([this.slug$, trigger$]).pipe(switchMap(([slug]) => fetch(slug).pipe(toLoadable()))),
      { initialValue: LOADING as Loadable<T> },
    );
  }

  private setSeo(p: StudentProfile): void {
    const name = personName(p);
    this.title.setTitle(`${name} — ${seoRole(p)} au LIMTIC`);
    const what = isDoctorant(p) ? 'Thèse' : 'Mémoire';
    const text = `${name}, ${seoRole(p).toLowerCase()} au LIMTIC. ${what} : ${p.sujet}`;
    this.meta.updateTag({ name: 'description', content: text.length > 158 ? text.slice(0, 155).replace(/\s+\S*$/, '') + '…' : text });
  }
}
