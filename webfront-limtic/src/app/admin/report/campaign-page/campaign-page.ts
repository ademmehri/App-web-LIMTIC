import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, inject, signal, viewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, filter, map, of, switchMap } from 'rxjs';

import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AuthService } from '../../../services/auth-service';
import { ReportService, ReportUnavailableError } from '../../../services/report.service';
import {
  AttentionKey, CampaignSettings, CampaignStatus, CampaignTask, RecordState, ReportCampaignDetail, SectionCode,
} from '../../../models/report.model';
import { LOADING, Loadable, toLoadable } from '../../../researchers/loadable';
import { CampaignRole, RECORD_STATE_LABEL, isStale, rightsFor, visibleTo } from '../../../report/campaign-rules';
import { CAMPAIGN_STEPS, SECTION_COUNT, isDone, pct } from '../../../report/report-sections';
import { AdminAccess } from '../../core/admin-access.service';
import { MemberOptionsService } from '../../core/member-options.service';
import { PickOption } from '../../ui/person-picker/person-picker';
import { StatusPill, PillTone } from '../../ui/status-pill/status-pill';
import { ReportStatTiles, ReportTile } from '../report-stat-tiles/report-stat-tiles';
import { ReportTabs } from '../report-tabs/report-tabs';
import { CampaignPipeline, PipelineSegment } from '../campaign-pipeline/campaign-pipeline';
import { CampaignSteps, StepRequest } from '../campaign-steps/campaign-steps';
import { TransitionDialog, TransitionStats } from '../transition-dialog/transition-dialog';
import { RecordMoveEvent, RecordsBoard } from '../records-board/records-board';
import { AttentionPoints } from '../attention-points/attention-points';
import { MyTasks, daysUntil } from '../my-tasks/my-tasks';
import { CampaignMeetings } from '../campaign-meetings/campaign-meetings';
import { CampaignSettingsPanel } from '../campaign-settings-panel/campaign-settings-panel';
import { num, plural, shortDay } from '../report-format';

const dataOf = <T>(l: Loadable<T>): T | null => (l.status === 'ok' ? l.data : null);
const failed = (l: Loadable<unknown>) => l.status === 'error';

const ROLE: Record<string, CampaignRole> = { admin: 'super-admin', director: 'directeur', researcher: 'chercheur' };
const STATUS_PILL: Record<CampaignStatus, [string, PillTone]> = {
  PREPARATION: ['Préparation', 'neutral'], SAISIE: ['Saisie ouverte', 'success'], REVUE: ['Revue', 'teal'], CLOTUREE: ['Clôturée', 'forest'],
};
const RECORD_STATES: RecordState[] = ['BROUILLON', 'SOUMIS', 'VALIDE', 'VERROUILLE', 'REJETE'];
const TONE: Record<RecordState, PipelineSegment['tone']> = {
  BROUILLON: 'draft', SOUMIS: 'submitted', VALIDE: 'validated', VERROUILLE: 'locked', REJETE: 'rejected',
};
const MOVE_TO = { submit: 'SOUMIS', validate: 'VALIDE', reject: 'REJETE' } as const;

/**
 * « Campagne {année} » (/admin/rapport/:annee/campagne) : pilotage du cycle de la campagne (Préparation → Saisie
 * ouverte → Revue → Clôturée) et suivi du cycle de chaque ligne des formulaires F1 à F18. Droits : direction et
 * super-administrateur pilotent les étapes et les paramètres ; validation selon `rightsFor` ; un chercheur ne voit
 * que ses lignes et ses tâches. Campagne clôturée : lecture seule, sauf réouverture (super-administrateur).
 */
@Component({
  selector: 'app-campaign-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Icon, StatusPill, ReportStatTiles, ReportTabs, CampaignPipeline, CampaignSteps, TransitionDialog, RecordsBoard,
    AttentionPoints, MyTasks, CampaignMeetings, CampaignSettingsPanel,
  ],
  templateUrl: './campaign-page.html',
  styleUrls: ['./campaign-page.css', './campaign-page-head.css'],
})
export class CampaignPage {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly access = inject(AdminAccess);
  private readonly options = inject(MemberOptionsService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly settingsPanel = viewChild(CampaignSettingsPanel);

  protected readonly currentYear = new Date().getFullYear();
  protected readonly me = (() => {
    const u = inject(AuthService).user();
    return u ? `${u.prenom} ${u.nom}`.trim() : '';
  })();
  protected readonly rights = computed(() => rightsFor(ROLE[this.access.role() ?? ''] ?? 'chercheur'));
  protected readonly staff = computed(() => this.rights().seeAll);

  protected readonly year = toSignal(this.route.paramMap.pipe(map(p => {
    const y = Number(p.get('annee'));
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : this.currentYear;
  })), { initialValue: this.currentYear });

  private readonly refresh = signal(0);
  protected readonly busy = signal(false);
  protected readonly rubrique = signal<SectionCode | ''>('');
  protected readonly etat = signal<RecordState | null>(null);
  protected readonly pending = signal<StepRequest | null>(null);
  protected readonly settingsOpen = signal(false);
  protected readonly people = signal<PickOption[]>([]);

  private readonly campaignsState = this.load(() => this.service.campaigns());
  private readonly detailState = this.load(y => this.service.campaign(y));
  private readonly progressState = this.load(y => this.service.progress(y, this.me));
  private readonly checksState = this.load(y => this.service.checks(y));
  private readonly transitionsState = this.load(y => this.service.transitionChecks(y));
  private readonly recordsState = this.load(y => this.service.records(y, this.me, !this.rights().seeAll));
  private readonly activityState = this.load(y => this.service.activity(y));
  private readonly alertsState = this.load(y => (this.rights().seeAll ? this.service.alerts(y) : of([])));
  private readonly tasksState = this.load(y => this.service.campaignTasks(y, this.me, this.rights()));

  constructor() {
    this.route.queryParamMap.pipe(map(q => q.get('etat'))).subscribe(e => {
      this.etat.set(RECORD_STATES.includes(e as RecordState) ? (e as RecordState) : null);
    });
  }

  protected readonly unavailable = computed(() => !this.service.available || failed(this.campaignsState()));
  protected readonly loading = computed(() => this.detailState().status === 'loading');
  protected readonly campaign = computed<ReportCampaignDetail | null>(() => dataOf(this.detailState()));
  protected readonly missing = computed(() => this.detailState().status === 'error');
  protected readonly years = computed(() => {
    const set = new Set([this.currentYear, this.year(), ...(dataOf(this.campaignsState()) ?? []).map(c => c.annee)]);
    return [...set].sort((a, b) => b - a);
  });
  protected readonly closed = computed(() => this.campaign()?.statut === 'CLOTUREE');
  protected readonly readOnly = computed(() => this.year() < this.currentYear || this.closed());
  protected readonly pill = computed(() => {
    const c = this.campaign();
    return c ? STATUS_PILL[c.statut] : null;
  });

  protected readonly sections = computed(() => dataOf(this.progressState())?.sections ?? null);
  protected readonly done = computed(() => {
    const s = this.sections();
    return s ? s.filter(isDone).length : null;
  });
  protected readonly ring = computed(() => {
    const d = this.done();
    const c = this.campaign();
    const value = d === null ? null : pct(d, SECTION_COUNT);
    const foot = c?.statut === 'CLOTUREE' && c.cloture ? `Clôturée le ${shortDay(c.cloture)}` : c?.cloturePrevue ? `Clôture prévue le ${shortDay(c.cloturePrevue)}` : 'Clôture à planifier';
    return { value, dash: value === null ? '0 100' : `${value} ${100 - value}`, foot, label: d === null ? 'Avancement indisponible' : `${d} rubriques complètes sur ${SECTION_COUNT}` };
  });

  protected readonly records = computed(() => {
    const r = dataOf(this.recordsState());
    return r ? r.items.filter(x => visibleTo(x, this.rights())) : null;
  });
  protected readonly recordsError = computed(() => failed(this.recordsState()));
  protected readonly checks = computed(() => dataOf(this.checksState()));
  protected readonly transitions = computed(() => dataOf(this.transitionsState()));
  protected readonly transitionsError = computed(() => failed(this.transitionsState()));
  protected readonly weeks = computed(() => dataOf(this.activityState()));
  protected readonly weeksError = computed(() => failed(this.activityState()));
  protected readonly alerts = computed(() => dataOf(this.alertsState()));
  protected readonly alertsError = computed(() => failed(this.alertsState()));
  protected readonly tasks = computed(() => dataOf(this.tasksState()));
  protected readonly tasksError = computed(() => failed(this.tasksState()));

  private readonly countBy = computed(() => {
    const list = this.records();
    const rub = this.rubrique();
    const counts = Object.fromEntries(RECORD_STATES.map(s => [s, 0])) as Record<RecordState, number>;
    (list ?? []).filter(r => !rub || r.section === rub).forEach(r => counts[r.etat]++);
    return list ? counts : null;
  });

  protected readonly cycle = computed<PipelineSegment[]>(() => {
    const c = this.campaign();
    if (!c) return [];
    const at = CAMPAIGN_STEPS.findIndex(s => s.key === c.statut);
    const real = (k: CampaignStatus) => [...c.historique].reverse().find(h => h.etape === k)?.date ?? null;
    const planned: Record<CampaignStatus, string | null> = { PREPARATION: null, SAISIE: c.ouverture, REVUE: c.finSaisie, CLOTUREE: c.cloturePrevue };
    return CAMPAIGN_STEPS.map((s, i) => {
      const r = i <= at ? real(s.key) : null;
      const caption = r ? shortDay(r) : planned[s.key] ? `Prévue le ${shortDay(planned[s.key])}` : 'Date à fixer';
      const tone = i < at ? 'past' : i === at ? 'current' : 'future';
      return { key: s.key, label: s.label, caption, tone, state: tone === 'past' ? 'terminée' : tone === 'current' ? 'étape actuelle' : 'à venir' };
    });
  });

  protected readonly cycleTotal = computed(() => {
    const c = this.campaign();
    return c ? (c.statut === 'CLOTUREE' ? 'Campagne terminée' : `Étape ${CAMPAIGN_STEPS.findIndex(s => s.key === c.statut) + 1} sur ${CAMPAIGN_STEPS.length}`) : '';
  });

  protected readonly stateSegments = computed<PipelineSegment[]>(() => {
    const counts = this.countBy();
    return RECORD_STATES.map(s => ({ key: s, label: RECORD_STATE_LABEL[s], value: counts ? counts[s] : null, tone: TONE[s] }));
  });
  protected readonly stateTotal = computed(() => {
    const c = this.countBy();
    return c ? plural(Object.values(c).reduce((n, v) => n + v, 0), 'enregistrement', 'enregistrements') : '—';
  });

  protected readonly stats = computed<TransitionStats>(() => {
    const all = this.records() ?? [];
    const count = (s: RecordState) => all.filter(r => r.etat === s).length;
    const owners = new Set((this.campaign()?.parametres.rubriques ?? []).filter(r => r.responsable).map(r => r.responsable!.nom));
    return { validated: count('VALIDE'), locked: count('VERROUILLE'), submitted: count('SOUMIS'), drafts: count('BROUILLON') + count('REJETE'), contributors: owners.size };
  });

  protected readonly pendingCheck = computed(() => {
    const p = this.pending();
    return p && p.kind !== 'reopen' ? this.transitions()?.find(t => t.from === p.from && t.to === p.to) ?? null : null;
  });

  protected readonly tiles = computed<ReportTile[]>(() => {
    const y = String(this.year());
    const page = ['/admin/rapport', y, 'campagne'];
    const list = this.records();
    const loadingR = this.recordsState().status === 'loading';
    const n = (s: RecordState) => (list ? list.filter(r => r.etat === s).length : null);
    const val = (v: number | null) => (loadingR ? undefined : v === null ? null : num(v));
    const tasks = this.tasks();
    const openTasks = tasks ? tasks.filter(t => t.etat !== 'FAIT') : null;
    const today = openTasks ? openTasks.filter(t => t.echeance && daysUntil(t.echeance) <= 0).length : null;
    const tasksTile: ReportTile = {
      key: 'tasks', label: 'Mes tâches', icon: 'check', value: this.tasksState().status === 'loading' ? undefined : openTasks ? num(openTasks.length) : null,
      hint: today === null ? 'Indisponible' : today ? `${today} pour aujourd’hui` : openTasks?.length ? 'Aucune pour aujourd’hui' : 'Rien à faire',
      progress: null, tone: today ? 'warn' : 'default', link: page, fragment: 'taches',
    };
    if (!this.staff()) {
      const drafts = n('BROUILLON');
      const rejected = n('REJETE');
      return [
        { key: 'mine', label: 'Mes enregistrements', icon: 'layers', value: val(list ? list.length : null), hint: drafts === null ? 'Indisponible' : drafts ? `${plural(drafts, 'brouillon', 'brouillons')} à soumettre` : 'Aucun brouillon en cours', progress: null, tone: 'default', link: page, query: {}, fragment: 'enregistrements' },
        { key: 'submitted', label: 'En attente de validation', icon: 'clock', value: val(n('SOUMIS')), hint: 'Soumis, pas encore validés', progress: null, tone: 'default', link: page, query: { etat: 'SOUMIS' }, fragment: 'enregistrements' },
        { key: 'rejected', label: 'À corriger', icon: 'alert', value: val(rejected), hint: rejected ? 'Rejetés avec un motif' : 'Aucun rejet', progress: null, tone: rejected ? 'danger' : 'default', link: page, query: { etat: 'REJETE' }, fragment: 'enregistrements' },
        tasksTile,
      ];
    }
    const waiting = list ? list.filter(r => r.etat === 'BROUILLON' || r.etat === 'SOUMIS' || r.etat === 'REJETE').length : null;
    const stale = list ? list.filter(r => isStale(r)).length : null;
    const blocking = this.checks()?.bloquants ?? null;
    return [
      { key: 'records', label: 'Enregistrements', icon: 'layers', value: val(list ? list.length : null), hint: waiting === null ? 'Indisponible' : waiting ? `${num(waiting)} en attente d’action` : 'Tout est validé', progress: null, tone: 'default', link: page, query: {}, fragment: 'enregistrements' },
      { key: 'pending', label: 'À valider', icon: 'check', value: val(n('SOUMIS')), hint: stale === null ? 'Indisponible' : stale ? `${stale} depuis plus de 7 jours` : 'Aucune attente prolongée', progress: null, tone: stale ? 'warn' : 'default', link: page, query: { etat: 'SOUMIS' }, fragment: 'enregistrements' },
      {
        key: 'checks', label: 'Contrôles bloquants', icon: 'alert', value: this.checksState().status === 'loading' ? undefined : blocking === null ? null : num(blocking),
        hint: blocking === null ? 'Indisponible' : blocking ? (blocking > 1 ? `${blocking} empêchent la version finale` : 'Empêche la version finale') : 'Aucun', progress: null, tone: blocking ? 'danger' : 'default',
        link: ['/admin/rapport', y, 'controles'],
      },
      tasksTile,
    ];
  });

  // ── Navigation ─────────────────────────────────────────────────────
  protected changeYear(e: Event): void {
    this.router.navigate(['/admin/rapport', (e.target as HTMLSelectElement).value, 'campagne']);
  }

  protected pickState(key: string | null): void {
    this.etat.set(key as RecordState | null);
  }

  private focusBoard(): void {
    if (!this.browser) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => document.getElementById('enregistrements')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }));
  }

  protected openRecord(code: SectionCode): void {
    this.router.navigate(['/admin/rapport', this.year(), 'formulaires', code]);
  }

  protected openPoint(key: AttentionKey): void {
    const detail = this.alerts()?.find(a => a.key === key)?.detail ?? '';
    switch (key) {
      case 'doctorants-etablissement': this.router.navigate(['/admin/doctorants']); break;
      case 'publications-auteur': this.router.navigate(['/admin/publications']); break;
      case 'cin': this.router.navigate([detail.includes('doctorant') ? '/admin/doctorants' : detail.includes('mastérien') ? '/admin/masteriens' : '/admin/cadres']); break;
      case 'rubriques-responsable': if (this.rights().settings && !this.readOnly()) this.openSettings(); break;
      case 'soumis-7j': this.rubrique.set(''); this.etat.set('SOUMIS'); this.focusBoard(); break;
    }
  }

  protected openTask(t: CampaignTask): void {
    if (t.id.startsWith('rubrique-') && t.section) { this.openRecord(t.section); return; }
    const etat: RecordState = t.id.startsWith('valider-') ? 'SOUMIS' : t.id === 'corriger' ? 'REJETE' : 'BROUILLON';
    this.rubrique.set(t.id.startsWith('valider-') && t.section ? t.section : '');
    this.etat.set(etat);
    this.focusBoard();
  }

  protected openSettings(): void {
    this.settingsOpen.set(true);
    if (!this.people().length) this.options.load().subscribe(o => this.people.set(o.people));
  }

  // ── Actions ────────────────────────────────────────────────────────
  protected confirmTransition(e: { motif: string | null }): void {
    const p = this.pending();
    if (!p) return;
    const y = this.year();
    if (p.kind === 'reopen') {
      this.run(this.service.setStatus(y, 'REVUE', e.motif), `Campagne ${y} rouverte : elle repasse en revue.`, () => this.pending.set(null));
      return;
    }
    const done: Record<CampaignStatus, string> = {
      PREPARATION: '', SAISIE: 'La saisie est ouverte.', REVUE: 'La campagne est en revue.', CLOTUREE: 'La campagne est clôturée et verrouillée.',
    };
    this.run(this.service.setStatus(y, p.to, e.motif, p.kind === 'force'), `${done[p.to]}${p.kind === 'force' ? ' Passage forcé journalisé.' : ''}`, () => this.pending.set(null));
  }

  protected onMove(e: RecordMoveEvent): void {
    const etat = MOVE_TO[e.move];
    const verb = { submit: 'soumis pour validation', validate: 'validé', reject: 'rejeté et renvoyé en brouillon' }[e.move];
    this.run(this.service.setRecordStatus(this.year(), e.record.id, etat, e.motif), `${e.record.intitule} : ${verb}.`);
  }

  protected onBulk(ids: string[]): void {
    this.run(this.service.bulkValidate(this.year(), ids), `${plural(ids.length, 'ligne validée', 'lignes validées')}.`);
  }

  protected saveSettings(s: CampaignSettings): void {
    this.run(this.service.saveSettings(this.year(), s), 'Paramètres de la campagne enregistrés.', () => {
      this.settingsPanel()?.markSaved();
      this.settingsOpen.set(false);
    });
  }

  private run(o: Observable<unknown>, success: string, after?: () => void): void {
    this.busy.set(true);
    o.subscribe({
      next: () => { this.busy.set(false); after?.(); this.toast.success(success); this.refresh.update(n => n + 1); },
      error: err => {
        this.busy.set(false);
        const msg = err instanceof ReportUnavailableError ? 'Action indisponible : le serveur ne gère pas encore le rapport.'
          : err instanceof Error && err.message === 'conditions' ? 'Les conditions de passage ne sont plus remplies : vérifiez les étapes.'
          : httpErrorMessage(err, 'L’action a échoué.');
        this.toast.error(msg);
        this.refresh.update(n => n + 1);
      },
    });
  }

  /** Chargement par année ; après une action, les données affichées restent visibles jusqu'à la réponse. */
  private load<T>(fn: (year: number) => Observable<T>) {
    const key = computed(() => ({ y: this.year(), r: this.refresh(), role: this.access.role() }));
    let last = '';
    return toSignal(toObservable(key).pipe(switchMap(k => {
      const id = `${k.y}|${k.role}`;
      const fresh = id !== last;
      last = id;
      return fn(k.y).pipe(toLoadable(), filter(l => fresh || l.status !== 'loading'));
    })), { initialValue: LOADING as Loadable<T> });
  }
}
