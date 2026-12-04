import { ChangeDetectionStrategy, Component, PLATFORM_ID, computed, effect, inject, untracked, viewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { ReportCampaignDetail, ReportProgress, ReportSummaryDetail } from '../../../../models/report.model';
import { ReportService } from '../../../../services/report.service';
import { LOADING, Loadable, toLoadable } from '../../../../researchers/loadable';
import { SECTION_CONFIG, SUMMARY_LINES } from '../../../../report/report-sections.config';
import { isDone } from '../../../../report/report-sections';
import { SUMMARY_RULES } from '../../../../report/report-rules';
import { AdminAccess } from '../../../core/admin-access.service';
import { downloadBlob, toCsv } from '../../../ui/csv';
import { ReportTabs } from '../../report-tabs/report-tabs';
import { ReportScreenHead } from '../../report-screen-head/report-screen-head';
import { dateTime } from '../../report-format';
import { SummaryTiles } from '../summary-tiles/summary-tiles';
import { StaffDonut } from '../staff-donut/staff-donut';
import { YearComparisonBars } from '../year-comparison-bars/year-comparison-bars';
import { AxisBars } from '../axis-bars/axis-bars';
import { LineState, SummaryRow, SummaryTable } from '../summary-table/summary-table';

const dataOf = <T>(l: Loadable<T>): T | null => (l.status === 'ok' ? l.data : null);

/**
 * « Récapitulatif » (/admin/rapport/:annee/recapitulatif) : tableau récapitulatif chiffré du rapport,
 * toujours calculé (jamais saisi), avec la répartition des effectifs, l'évolution et la production par axe.
 */
@Component({
  selector: 'app-report-summary-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ReportTabs, ReportScreenHead, SummaryTiles, StaffDonut, YearComparisonBars, AxisBars, SummaryTable],
  templateUrl: './report-summary-page.html',
  styleUrl: './report-summary-page.css',
})
export class ReportSummaryPage {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly table = viewChild(SummaryTable);
  protected readonly staff = inject(AdminAccess).isStaff;

  protected readonly currentYear = new Date().getFullYear();
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  private readonly fragment = toSignal(this.route.fragment, { initialValue: this.route.snapshot.fragment });
  protected readonly year = computed(() => {
    const y = Number(this.params().get('annee'));
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : this.currentYear;
  });
  protected readonly years = computed(() => [...new Set([this.currentYear, this.year(), this.currentYear - 1])].sort((a, b) => b - a));

  private readonly summaryState = toSignal(toObservable(this.year).pipe(switchMap(y => this.service.summaryDetail(y).pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<ReportSummaryDetail> });
  private readonly progressState = toSignal(toObservable(this.year).pipe(switchMap(y => this.service.progress(y, '').pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<ReportProgress> });
  private readonly campaignState = toSignal(toObservable(this.year).pipe(switchMap(y => this.service.campaign(y).pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<ReportCampaignDetail> });

  protected readonly summary = computed(() => dataOf(this.summaryState()));
  protected readonly error = computed(() => this.summaryState().status === 'error');
  protected readonly closed = computed(() => dataOf(this.campaignState())?.statut === 'CLOTUREE');
  protected readonly preview = computed(() => this.summary()?.source === 'apercu');
  protected readonly hasPrevious = computed(() => !!this.summary()?.precedent);
  protected readonly computedAt = computed(() => (this.summary() ? dateTime(this.summary()!.calculeLe) : null));
  protected readonly excelAvailable = environment.reportApi && environment.reportPreviewApi;

  protected readonly rows = computed<SummaryRow[] | null>(() => {
    const s = this.summary();
    if (!s) return null;
    const progress = dataOf(this.progressState())?.sections ?? [];
    return SUMMARY_LINES.map(def => {
      const line = s.lignes.find(l => l.code === def.code) ?? { code: def.code, valeur: s.valeurs[def.key], precedent: s.precedent?.[def.key] ?? null, elements: [] };
      const p = progress.find(x => x.code === def.section);
      const state: LineState = p?.neant ? 'NEANT' : p && isDone(p) ? 'COMPLETE' : 'PROVISOIRE';
      return { def, line, state };
    });
  });

  constructor() {
    effect(() => {
      const f = this.fragment();
      if (!f || !this.rows() || !this.browser) return;
      untracked(() => this.reveal(f));
    });
  }

  protected changeYear(y: number): void {
    this.router.navigate(['/admin/rapport', y, 'recapitulatif']);
  }

  /** Fait défiler jusqu'à une partie ou une ligne du tableau ; une ligne est dépliée. */
  protected reveal(target: string): void {
    if (target.startsWith('ligne-')) this.table()?.toggle(target.slice(6), true);
    setTimeout(() => {
      const el = document.getElementById(target);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    });
  }

  protected exportAs(format: 'csv' | 'xlsx'): void {
    const y = this.year();
    if (format === 'xlsx') {
      this.service.summaryExport(y, 'xlsx').subscribe({
        next: b => downloadBlob(b, `LIMTIC_Recapitulatif_${y}.xlsx`),
        error: err => this.toast.error(httpErrorMessage(err, 'L’export Excel a échoué.')),
      });
      return;
    }
    const rows = this.rows() ?? [];
    const prev = this.hasPrevious();
    const header = ['Code', 'Rubrique', `Valeur ${y}`, ...(prev ? [String(y - 1), 'Écart'] : []), 'Source', 'État', 'Règle de calcul'];
    const STATE = { COMPLETE: 'Complète', PROVISOIRE: 'Provisoire', NEANT: 'Néant' };
    const lines = rows.map(r => {
      const v = r.line.valeur;
      const p = r.line.precedent;
      return [
        r.def.code, r.def.intitule, v ?? '',
        ...(prev ? [p ?? '', v !== null && p !== null ? v - p : ''] : []),
        `${r.def.section} ${SECTION_CONFIG.get(r.def.section)!.titre}`, STATE[r.state],
        SUMMARY_RULES.find(x => x.key === r.def.key)?.regle ?? '',
      ];
    });
    downloadBlob(toCsv(header, lines), `LIMTIC_Recapitulatif_${y}${this.closed() ? '' : '_provisoire'}.csv`);
    this.toast.success('Récapitulatif exporté en CSV.');
  }
}
