import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, filter, switchMap } from 'rxjs';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { CheckResult, ReportChecksDetail, SectionCode } from '../../../../models/report.model';
import { ReportService, ReportUnavailableError } from '../../../../services/report.service';
import { LOADING, Loadable, toLoadable } from '../../../../researchers/loadable';
import { checkCounts } from '../../../../report/report-checks';
import { SECTION_CONFIG, SECTION_ORDER } from '../../../../report/report-sections.config';
import { AdminAccess } from '../../../core/admin-access.service';
import { ReportTabs } from '../../report-tabs/report-tabs';
import { ReportScreenHead } from '../../report-screen-head/report-screen-head';
import { dateTime } from '../../report-format';
import { ChecksVerdict } from '../checks-verdict/checks-verdict';
import { CheckGroup } from '../check-group/check-group';
import { IgnoreCheckDialog } from '../ignore-check-dialog/ignore-check-dialog';

type Tab = 'bloquants' | 'avertissements' | 'reussis' | 'ignores';

const TABS: { key: Tab; label: string }[] = [
  { key: 'bloquants', label: 'Bloquants' },
  { key: 'avertissements', label: 'Avertissements' },
  { key: 'reussis', label: 'Réussis' },
  { key: 'ignores', label: 'Ignorés' },
];

const MATCH: Record<Tab, (r: CheckResult) => boolean> = {
  bloquants: r => r.niveau === 'BLOQUANT' && r.etat === 'ECHEC',
  avertissements: r => r.niveau === 'AVERTISSEMENT' && r.etat === 'ECHEC',
  reussis: r => r.etat === 'REUSSI',
  ignores: r => r.etat === 'IGNORE',
};

const dataOf = <T>(l: Loadable<T>): T | null => (l.status === 'ok' ? l.data : null);

/**
 * « Contrôles » (/admin/rapport/:annee/controles) : ce qui empêche la version finale et ce qui mérite une
 * vérification, groupé par rubrique, avec « Corriger » qui ouvre la rubrique filtrée sur les lignes concernées.
 */
@Component({
  selector: 'app-report-checks-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ReportTabs, ReportScreenHead, ChecksVerdict, CheckGroup, IgnoreCheckDialog],
  templateUrl: './report-checks-page.html',
  styleUrl: './report-checks-page.css',
})
export class ReportChecksPage {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly access = inject(AdminAccess);

  protected readonly currentYear = new Date().getFullYear();
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly year = computed(() => {
    const y = Number(this.params().get('annee'));
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : this.currentYear;
  });
  protected readonly years = computed(() => [...new Set([this.currentYear, this.year(), this.currentYear - 1])].sort((a, b) => b - a));

  private readonly refresh = signal(0);
  protected readonly running = signal(false);
  protected readonly busy = signal(false);
  protected readonly ignoring = signal<CheckResult | null>(null);
  protected readonly chosen = signal<Tab | null>(null);
  protected readonly rubrique = signal<SectionCode | ''>('');
  protected readonly collapsed = signal<ReadonlySet<SectionCode>>(new Set());
  /** Résultat d'une action (relance, ignorer) : remplace le chargement jusqu'au prochain changement d'année. */
  private readonly override = signal<ReportChecksDetail | null>(null);

  private readonly state = toSignal(toObservable(computed(() => ({ y: this.year(), r: this.refresh() }))).pipe(
    switchMap(k => { this.override.set(null); return this.service.checksDetail(k.y).pipe(toLoadable()); }),
  ), { initialValue: LOADING as Loadable<ReportChecksDetail> });
  private readonly campaignState = toSignal(toObservable(this.year).pipe(switchMap(y => this.service.campaign(y).pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<never> });

  protected readonly unavailable = computed(() => !this.service.available);
  protected readonly error = computed(() => this.state().status === 'error' && !this.override());
  protected readonly detail = computed(() => this.override() ?? dataOf(this.state()));
  protected readonly results = computed(() => this.detail()?.resultats ?? null);
  protected readonly totals = computed(() => (this.results() ? checkCounts(this.results()!) : null));
  protected readonly campaign = computed(() => dataOf(this.campaignState()));
  protected readonly finalAllowed = computed(() => ['REVUE', 'CLOTUREE'].includes(this.campaign()?.statut ?? ''));
  protected readonly canIgnore = computed(() => this.access.isStaff() && this.campaign()?.statut !== 'CLOTUREE');
  protected readonly lastRun = computed(() => (this.detail() ? dateTime(this.detail()!.executeLe) : null));

  protected readonly tabs = TABS;
  protected readonly tab = computed<Tab>(() => {
    const c = this.chosen();
    if (c) return c;
    const t = this.totals();
    return t?.bloquants ? 'bloquants' : t?.avertissements ? 'avertissements' : 'reussis';
  });
  protected readonly counts = computed(() => {
    const r = this.results() ?? [];
    return Object.fromEntries(TABS.map(t => [t.key, r.filter(MATCH[t.key]).length])) as Record<Tab, number>;
  });
  protected readonly sectionOptions = SECTION_ORDER.map(c => ({ code: c, label: `${c} · ${SECTION_CONFIG.get(c)!.titreCourt}` }));

  protected readonly groups = computed(() => {
    const all = this.results() ?? [];
    const match = MATCH[this.tab()];
    const only = this.rubrique();
    return SECTION_ORDER
      .filter(code => !only || code === only)
      .map(code => ({ code, all: all.filter(r => r.section === code), shown: all.filter(r => r.section === code && match(r)) }))
      .filter(g => g.shown.length);
  });

  protected readonly emptyText = computed(() => ({
    bloquants: 'Aucune erreur bloquante : rien n’empêche la version finale.',
    avertissements: 'Aucun avertissement en attente.',
    reussis: 'Aucun contrôle réussi pour le moment.',
    ignores: 'Aucun avertissement ignoré.',
  })[this.tab()]);

  protected setTab(t: Tab): void {
    this.chosen.set(t);
  }

  protected onTabKey(e: KeyboardEvent, i: number): void {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const t = TABS[(next + TABS.length) % TABS.length];
    this.setTab(t.key);
    (document.getElementById(`ctab-${t.key}`) as HTMLElement | null)?.focus();
  }

  protected isOpen(code: SectionCode): boolean {
    return !this.collapsed().has(code);
  }

  protected toggleGroup(code: SectionCode, open: boolean): void {
    this.collapsed.update(s => {
      const next = new Set(s);
      if (open) next.delete(code); else next.add(code);
      return next;
    });
  }

  protected setAll(open: boolean): void {
    this.collapsed.set(open ? new Set() : new Set(this.groups().map(g => g.code)));
  }

  protected changeYear(y: number): void {
    this.chosen.set(null);
    this.router.navigate(['/admin/rapport', y, 'controles']);
  }

  protected rerun(): void {
    this.running.set(true);
    this.service.runChecks(this.year()).subscribe({
      next: d => {
        this.running.set(false);
        this.override.set(d);
        const t = checkCounts(d.resultats);
        this.toast.success(t.bloquants ? `Contrôles relancés : ${t.bloquants} bloquant(s), ${t.avertissements} avertissement(s).` : `Contrôles relancés : aucun bloquant, ${t.avertissements} avertissement(s).`);
      },
      error: err => { this.running.set(false); this.toast.error(this.message(err, 'Les contrôles n’ont pas pu être relancés.')); },
    });
  }

  protected confirmIgnore(motif: string): void {
    const r = this.ignoring();
    if (r) this.act(this.service.ignoreCheck(this.year(), r.id, motif), 'Avertissement ignoré : le motif est enregistré dans le journal d’audit.', () => this.ignoring.set(null));
  }

  protected restore(r: CheckResult): void {
    this.act(this.service.ignoreCheck(this.year(), r.id, null), 'Avertissement rétabli.');
  }

  protected generateFinal(): void {
    this.router.navigate(['/admin/rapport', this.year(), 'rapports'], { queryParams: { generer: 'finale' } });
  }

  protected retry(): void {
    this.refresh.update(n => n + 1);
  }

  private act(o: Observable<ReportChecksDetail>, success: string, after?: () => void): void {
    this.busy.set(true);
    o.pipe(filter(Boolean)).subscribe({
      next: d => { this.busy.set(false); this.override.set(d); after?.(); this.toast.success(success); },
      error: err => { this.busy.set(false); this.toast.error(this.message(err, 'L’action a échoué.')); },
    });
  }

  private message(err: unknown, fallback: string): string {
    if (err instanceof ReportUnavailableError) return 'Action indisponible : le serveur ne gère pas encore les contrôles du rapport.';
    if (err instanceof Error && err.message === 'bloquant') return 'Un contrôle bloquant ne peut pas être ignoré.';
    return httpErrorMessage(err, fallback);
  }
}
