import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, map, switchMap } from 'rxjs';

import { Icon, IconName } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AuthService } from '../../../services/auth-service';
import { ReportService, ReportUnavailableError } from '../../../services/report.service';
import { CampaignStatus, ReportCampaign, ReportEvent, SectionCode } from '../../../models/report.model';
import { LOADING, Loadable, toLoadable } from '../../../researchers/loadable';
import { SECTION_COUNT, daysLeft, isDone, pct } from '../../../report/report-sections';
import { AdminAccess } from '../../core/admin-access.service';
import { ActivityFeed, ActivityItem, ActivityTone } from '../../widgets/activity-feed/activity-feed';
import { CampaignHeader } from '../campaign-header/campaign-header';
import { ReportStatTiles, ReportTile } from '../report-stat-tiles/report-stat-tiles';
import { SectionsProgress } from '../sections-progress/sections-progress';
import { CompletionDonut } from '../completion-donut/completion-donut';
import { EntryActivityChart } from '../entry-activity-chart/entry-activity-chart';
import { YearComparison } from '../year-comparison/year-comparison';
import { SummaryPreview } from '../summary-preview/summary-preview';
import { ReportTasks } from '../report-tasks/report-tasks';
import { DeadlinesCard } from '../deadlines-card/deadlines-card';
import { ContributorsCard, contributorsOf, lateTargets } from '../contributors-card/contributors-card';
import { QuickGenerate } from '../quick-generate/quick-generate';
import { RecentVersions } from '../recent-versions/recent-versions';
import { num, plural, shortDay } from '../report-format';

const EVENT_STYLE: Record<ReportEvent['type'], [IconName, ActivityTone, string]> = {
  SAISIE: ['edit', 'info', 'Saisie'],
  VALIDATION: ['check', 'success', 'Validation'],
  REJET: ['close', 'warning', 'Rejet'],
  GENERATION: ['file', 'teal', 'Génération'],
  CAMPAGNE: ['calendar', 'neutral', 'Campagne'],
};

const dataOf = <T>(l: Loadable<T>): T | null => (l.status === 'ok' ? l.data : null);
const failed = (l: Loadable<unknown>) => l.status === 'error';

/**
 * Tableau de bord du rapport d'activité (/admin/rapport, /admin/rapport/:annee) : campagne, indicateurs,
 * avancement des 18 rubriques, graphiques, récapitulatif provisoire, file de travail, échéances,
 * contributeurs, activité, génération et versions. Un chercheur ne voit que ses rubriques et ses lignes.
 */
@Component({
  selector: 'app-report-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Icon, ActivityFeed, CampaignHeader, ReportStatTiles, SectionsProgress, CompletionDonut, EntryActivityChart,
    YearComparison, SummaryPreview, ReportTasks, DeadlinesCard, ContributorsCard, QuickGenerate, RecentVersions,
  ],
  templateUrl: './report-dashboard.html',
  styleUrl: './report-dashboard.css',
})
export class ReportDashboard {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly access = inject(AdminAccess);
  private readonly header = viewChild(CampaignHeader);

  protected readonly currentYear = new Date().getFullYear();
  protected readonly staff = this.access.isStaff();
  protected readonly canManage = this.staff;
  protected readonly firstName = this.auth.user()?.prenom ?? '';
  private readonly me = (() => {
    const u = this.auth.user();
    return u ? `${u.prenom} ${u.nom}`.trim() : '';
  })();

  protected readonly year = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map(p => {
      const y = Number(p.get('annee'));
      return Number.isInteger(y) && y > 2000 && y < 2100 ? y : this.currentYear;
    })),
    { initialValue: this.currentYear },
  );
  private readonly refresh = signal(0);
  protected readonly busy = signal(false);

  private readonly campaignsState = this.load(() => this.service.campaigns(), false);
  private readonly progressState = this.load(y => this.service.progress(y, this.me));
  private readonly checksState = this.load(y => this.service.checks(y));
  private readonly activityState = this.load(y => this.service.activity(y));
  private readonly summaryState = this.load(y => this.service.summary(y));
  private readonly tasksState = this.load(y => this.service.tasks(y, this.staff ? null : this.me));
  private readonly versionsState = this.load(y => this.service.versions(y));
  private readonly eventsState = this.load(y => this.service.recent(y));

  protected readonly unavailable = computed(() => {
    const s = this.campaignsState();
    return !this.service.available || (s.status === 'error');
  });
  protected readonly campaignsLoading = computed(() => this.campaignsState().status === 'loading');
  protected readonly campaign = computed<ReportCampaign | null>(() => (dataOf(this.campaignsState()) ?? []).find(c => c.annee === this.year()) ?? null);
  protected readonly years = computed(() => {
    const set = new Set([this.currentYear, this.year(), ...(dataOf(this.campaignsState()) ?? []).map(c => c.annee)]);
    return [...set].sort((a, b) => b - a);
  });
  protected readonly readOnly = computed(() => this.year() < this.currentYear);
  protected readonly closed = computed(() => this.campaign()?.statut === 'CLOTUREE');

  /** Un chercheur ne voit que les rubriques dont il est responsable ou où il a des lignes. */
  protected readonly sections = computed(() => {
    const p = dataOf(this.progressState());
    if (!p) return null;
    if (this.staff) return p.sections;
    const me = this.me.toLowerCase();
    return p.sections.filter(s => s.mesLignes > 0 || s.responsable?.nom.toLowerCase() === me);
  });
  protected readonly progressError = computed(() => failed(this.progressState()));
  protected readonly checks = computed(() => dataOf(this.checksState()));
  protected readonly activity = computed(() => dataOf(this.activityState()));
  protected readonly activityError = computed(() => failed(this.activityState()));
  protected readonly summary = computed(() => dataOf(this.summaryState()));
  protected readonly summaryError = computed(() => failed(this.summaryState()));
  protected readonly tasks = computed(() => dataOf(this.tasksState()));
  protected readonly tasksError = computed(() => failed(this.tasksState()));
  protected readonly versions = computed(() => dataOf(this.versionsState()));
  protected readonly versionsError = computed(() => failed(this.versionsState()));

  protected readonly contributors = computed(() => {
    const p = dataOf(this.progressState());
    return p ? contributorsOf(p.sections, this.campaign()) : null;
  });
  protected readonly late = computed(() => lateTargets(this.contributors() ?? []));

  protected readonly feed = computed<ActivityItem[] | null>(() => {
    const e = dataOf(this.eventsState());
    if (failed(this.eventsState())) return [];
    const mine = (x: ReportEvent) => this.staff || x.auteur.toLowerCase() === this.me.toLowerCase();
    return e ? e.filter(mine).map(x => {
      const [icon, tone, kind] = EVENT_STYLE[x.type];
      return { key: x.id, icon, tone, kind, label: x.libelle, author: x.auteur, date: x.date };
    }) : null;
  });

  protected readonly tiles = computed<ReportTile[]>(() => {
    const y = this.year();
    const p = this.progressState();
    const sections = dataOf(p)?.sections ?? null;
    const done = sections ? sections.filter(isDone).length : null;
    const pending = sections ? sections.reduce((n, s) => n + s.soumises, 0) : null;
    const c = this.checksState();
    const blocking = dataOf(c)?.bloquants ?? null;
    const camp = this.campaign();
    const days = daysLeft(camp);
    const loading = (l: Loadable<unknown>) => l.status === 'loading';
    return [
      {
        key: 'sections', label: 'Rubriques complètes', icon: 'layers',
        value: loading(p) ? undefined : done === null ? null : `${done} / ${SECTION_COUNT}`,
        hint: done === null ? 'Avancement indisponible' : `${pct(done, SECTION_COUNT)} % des rubriques`,
        progress: done === null ? null : pct(done, SECTION_COUNT), tone: done === SECTION_COUNT ? 'ok' : 'default',
        link: ['/admin/rapport', String(y), 'formulaires'],
      },
      {
        key: 'pending', label: 'Lignes à valider', icon: 'check',
        value: loading(p) ? undefined : pending === null ? null : num(pending),
        hint: pending === null ? 'Indisponible' : pending ? 'Soumises, en attente de validation' : 'Rien en attente',
        progress: null, tone: pending ? 'warn' : 'default', link: ['/admin/rapport', String(y), this.staff ? 'validation' : 'formulaires'],
      },
      {
        key: 'checks', label: 'Contrôles bloquants', icon: 'alert',
        value: loading(c) ? undefined : blocking === null ? null : num(blocking),
        hint: blocking === null ? 'Indisponible' : blocking ? 'Empêchent la version finale' : `Aucun · ${plural(dataOf(c)?.avertissements ?? 0, 'avertissement', 'avertissements')}`,
        progress: null, tone: blocking ? 'danger' : 'default', link: ['/admin/rapport', String(y), this.staff ? 'controles' : 'formulaires'],
      },
      {
        key: 'deadline', label: 'Échéance de saisie', icon: 'clock',
        value: this.campaignsLoading() ? undefined : camp?.statut === 'CLOTUREE' ? 'Clôturée' : days === null ? null : days >= 0 ? plural(days, 'jour', 'jours') : 'Dépassée',
        hint: camp?.statut === 'CLOTUREE' ? `Campagne close le ${shortDay(camp.cloture)}` : camp?.finSaisie ? `Fin de la saisie le ${shortDay(camp.finSaisie)}` : 'Échéance non fixée',
        progress: null, tone: camp?.statut === 'CLOTUREE' ? 'ok' : days !== null && days < 0 ? 'danger' : days !== null && days <= 7 ? 'warn' : 'default',
        link: ['/admin/rapport', String(y), 'formulaires'], query: { etat: 'en-retard' },
      },
    ];
  });

  protected changeYear(y: number): void {
    this.router.navigate(y === this.currentYear ? ['/admin/rapport'] : ['/admin/rapport', y]);
  }

  protected createCampaign(): void {
    this.run(this.service.createCampaign(this.year()), `Campagne ${this.year()} créée : fixez les dates puis ouvrez la saisie.`);
  }

  protected transition(e: { to: CampaignStatus; motif: string | null }): void {
    const labels: Record<CampaignStatus, string> = {
      PREPARATION: 'en préparation', SAISIE: 'ouverte à la saisie', REVUE: e.motif ? 'rouverte (revue)' : 'en revue', CLOTUREE: 'clôturée et verrouillée',
    };
    this.run(this.service.setStatus(this.year(), e.to, e.motif), `Campagne ${this.year()} ${labels[e.to]}.`);
  }

  protected setNeant(e: { code: SectionCode; value: boolean }): void {
    this.run(this.service.setNeant(this.year(), e.code, e.value), e.value ? `${e.code} marquée « Néant ».` : `${e.code} : marquage « Néant » retiré.`);
  }

  protected remind(e: { destinataires: string[]; message: string }): void {
    this.run(this.service.reminders(this.year(), e), `Relance envoyée à ${plural(e.destinataires.length, 'contributeur', 'contributeurs')}.`);
  }

  protected remindOwner(code: SectionCode): void {
    const owner = this.sections()?.find(s => s.code === code)?.responsable;
    if (!owner) return;
    this.remind({ destinataires: [owner.nom], message: `Merci de compléter la rubrique ${code} du rapport ${this.year()}.` });
  }

  protected openRemind(): void {
    this.header()?.openRemind();
  }

  private run(o: Observable<unknown>, success: string): void {
    this.busy.set(true);
    o.subscribe({
      next: () => { this.busy.set(false); this.toast.success(success); this.refresh.update(n => n + 1); },
      error: err => {
        this.busy.set(false);
        this.toast.error(err instanceof ReportUnavailableError ? 'Action indisponible : le serveur ne gère pas encore le rapport.' : httpErrorMessage(err, 'L’action a échoué.'));
      },
    });
  }

  /** Chargement par année (et après chaque action) ; `perYear` faux : une seule liste pour toutes les années. */
  private load<T>(fn: (year: number) => Observable<T>, perYear = true) {
    const key = computed(() => ({ y: perYear ? this.year() : 0, r: this.refresh() }));
    return toSignal(toObservable(key).pipe(switchMap(k => fn(perYear ? k.y : this.year()).pipe(toLoadable()))), { initialValue: LOADING as Loadable<T> });
  }

}
