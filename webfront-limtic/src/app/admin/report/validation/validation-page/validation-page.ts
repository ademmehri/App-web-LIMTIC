import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, filter, switchMap } from 'rxjs';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { AuthService } from '../../../../services/auth-service';
import { ReportService, ReportUnavailableError } from '../../../../services/report.service';
import { RecordPage, ReportCampaignDetail, ReportRecord, SectionCode } from '../../../../models/report.model';
import { LOADING, Loadable, toLoadable } from '../../../../researchers/loadable';
import { STALE_DAYS, daysSince, isStale, rightsFor, roleOf } from '../../../../report/campaign-rules';
import { rowPermissions } from '../../../../report/form-rules';
import { SECTION_CONFIG, SECTION_ORDER, isLinked } from '../../../../report/report-sections.config';
import { AdminAccess } from '../../../core/admin-access.service';
import { ReportStatTiles, ReportTile } from '../../report-stat-tiles/report-stat-tiles';
import { ReportTabs } from '../../report-tabs/report-tabs';
import { num, plural } from '../../report-format';
import { BulkActionsBar } from '../bulk-actions-bar/bulk-actions-bar';
import { RecordDetailPanel } from '../record-detail-panel/record-detail-panel';
import { RejectDialog } from '../reject-dialog/reject-dialog';
import { RowAbility, ValidationTable } from '../validation-table/validation-table';

type Tab = 'a-valider' | 'valides' | 'rejetes' | 'tous';
const TABS: { key: Tab; label: string }[] = [
  { key: 'a-valider', label: 'À valider' }, { key: 'valides', label: 'Validés' }, { key: 'rejetes', label: 'Rejetés' }, { key: 'tous', label: 'Tous' },
];
const PERIODS = [
  { key: '', label: 'Toutes les dates' }, { key: '7', label: '7 derniers jours' }, { key: '30', label: '30 derniers jours' }, { key: 'old', label: `Il y a plus de ${STALE_DAYS} jours` },
];
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * « Validation » (/admin/rapport/:annee/validation) : file de travail de l'administration et de la direction.
 * Tuiles, onglets, filtres, tableau avec rejet et validation en un clic ou en lot, panneau de détail.
 * Après chaque action : transition douce de la ligne, compteurs mis à jour, toast avec « Annuler ».
 */
@Component({
  selector: 'app-validation-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ReportStatTiles, ReportTabs, ValidationTable, BulkActionsBar, RecordDetailPanel, RejectDialog],
  templateUrl: './validation-page.html',
  styleUrl: './validation-page.css',
})
export class ValidationPage {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly access = inject(AdminAccess);

  protected readonly currentYear = new Date().getFullYear();
  protected readonly me = (() => {
    const u = inject(AuthService).user();
    return u ? `${u.prenom} ${u.nom}`.trim() : '';
  })();
  protected readonly role = computed(() => roleOf(this.access.role()));
  protected readonly rights = computed(() => rightsFor(this.role()));

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly year = computed(() => {
    const y = Number(this.params().get('annee'));
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : this.currentYear;
  });

  protected readonly tabs = TABS;
  protected readonly periods = PERIODS;
  protected readonly sectionCodes = SECTION_ORDER;
  protected readonly config = SECTION_CONFIG;
  protected readonly tab = signal<Tab>('a-valider');
  protected readonly rubrique = signal<SectionCode | ''>(SECTION_ORDER.includes(this.route.snapshot.queryParamMap.get('rubrique') as SectionCode) ? this.route.snapshot.queryParamMap.get('rubrique') as SectionCode : '');
  protected readonly auteur = signal('');
  protected readonly axe = signal('');
  protected readonly periode = signal('');
  protected readonly query = signal('');
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly flash = signal<string | null>(null);
  protected readonly detailId = signal<string | null>(null);
  protected readonly rejecting = signal<ReportRecord[] | null>(null);
  protected readonly busy = signal(false);
  private readonly refresh = signal(0);
  protected readonly detailRefresh = signal(0);

  private last = '';
  private readonly recordsState = toSignal(toObservable(computed(() => ({ y: this.year(), r: this.refresh() }))).pipe(switchMap(k => {
    const fresh = String(k.y) !== this.last;
    this.last = String(k.y);
    return this.service.records(k.y, this.me, false).pipe(toLoadable(), filter(l => fresh || l.status !== 'loading'));
  })), { initialValue: LOADING as Loadable<RecordPage> });
  private readonly campaignState = toSignal(toObservable(this.year).pipe(switchMap(y => this.service.campaign(y).pipe(toLoadable()))), { initialValue: LOADING as Loadable<ReportCampaignDetail> });

  protected readonly unavailable = computed(() => !this.service.available || this.recordsState().status === 'error');
  private readonly status = computed(() => {
    const c = this.campaignState();
    return c.status === 'ok' ? c.data.statut : 'PREPARATION';
  });
  protected readonly readOnly = computed(() => this.year() < this.currentYear || this.status() === 'CLOTUREE');
  /** Lignes passées par la validation : on écarte les brouillons jamais soumis. */
  private readonly all = computed(() => {
    const s = this.recordsState();
    return s.status === 'ok' ? s.data.items.filter(r => r.etat !== 'BROUILLON' || !!r.soumisLe) : null;
  });

  protected readonly ability = (r: ReportRecord): RowAbility => {
    const p = rowPermissions(r, this.rights(), this.role(), this.status(), this.readOnly(), isLinked(r.section), r.section);
    return { validate: p.validate, reject: p.reject, self: r.mienne && r.etat === 'SOUMIS' && this.role() !== 'super-admin' };
  };

  protected readonly authors = computed(() => [...new Set((this.all() ?? []).map(r => r.auteur))].sort((a, b) => a.localeCompare(b, 'fr')));
  protected readonly axes = computed(() => [...new Set((this.all() ?? []).map(r => r.axe).filter((a): a is string => !!a))].sort((a, b) => a.localeCompare(b, 'fr')));

  private readonly filtered = computed(() => {
    const q = norm(this.query().trim());
    const p = this.periode();
    return (this.all() ?? []).filter(r => {
      const d = r.soumisLe ? daysSince(r.soumisLe) : null;
      return (!this.rubrique() || r.section === this.rubrique()) && (!this.auteur() || r.auteur === this.auteur()) && (!this.axe() || r.axe === this.axe())
        && (!p || (d !== null && (p === 'old' ? d > STALE_DAYS : d <= Number(p))))
        && (!q || norm(`${r.intitule} ${r.auteur} ${r.section} ${r.personne?.nom ?? ''}`).includes(q));
    });
  });
  protected readonly counts = computed(() => {
    const l = this.filtered();
    return {
      'a-valider': l.filter(r => r.etat === 'SOUMIS').length,
      valides: l.filter(r => r.etat === 'VALIDE' || r.etat === 'VERROUILLE').length,
      rejetes: l.filter(r => r.etat === 'REJETE').length,
      tous: l.length,
    } as Record<Tab, number>;
  });
  protected readonly rows = computed(() => {
    if (!this.all()) return null;
    const t = this.tab();
    return this.filtered().filter(r => t === 'tous' || (t === 'a-valider' ? r.etat === 'SOUMIS' : t === 'rejetes' ? r.etat === 'REJETE' : r.etat === 'VALIDE' || r.etat === 'VERROUILLE'));
  });

  protected readonly tiles = computed<ReportTile[]>(() => {
    const all = this.all();
    const loading = this.recordsState().status === 'loading';
    const v = (n: number | null) => (loading ? undefined : n === null ? null : num(n));
    const count = (f: (r: ReportRecord) => boolean) => (all ? all.filter(f).length : null);
    const page = ['/admin/rapport', String(this.year()), 'validation'];
    const stale = count(r => isStale(r));
    return [
      { key: 'todo', label: 'À valider', icon: 'check', value: v(count(r => r.etat === 'SOUMIS')), hint: 'Soumis, en attente de décision', progress: null, tone: 'default', link: page },
      { key: 'week', label: 'Validés cette semaine', icon: 'award', value: v(count(r => (r.etat === 'VALIDE' || r.etat === 'VERROUILLE') && !!r.valideLe && daysSince(r.valideLe) < 7)), hint: '7 derniers jours', progress: null, tone: 'ok', link: page },
      { key: 'rejected', label: 'Rejetés', icon: 'close', value: v(count(r => r.etat === 'REJETE')), hint: 'En correction chez leur auteur', progress: null, tone: 'default', link: page },
      { key: 'stale', label: `En attente depuis plus de ${STALE_DAYS} jours`, icon: 'clock', value: v(stale), hint: stale ? 'À traiter en priorité' : 'Aucune attente prolongée', progress: null, tone: stale ? 'warn' : 'default', link: page },
    ];
  });

  protected readonly selectedRows = computed(() => (this.all() ?? []).filter(r => this.selected().has(r.id) && r.etat === 'SOUMIS'));
  protected readonly bulkValidatable = computed(() => this.selectedRows().filter(r => this.ability(r).validate));
  protected readonly bulkRejectable = computed(() => this.selectedRows().filter(r => this.ability(r).reject));
  protected readonly filtersOn = computed(() => !!(this.rubrique() || this.auteur() || this.axe() || this.periode() || this.query()));

  protected readonly detailRow = computed(() => (this.all() ?? []).find(r => r.id === this.detailId()) ?? null);
  protected readonly detailPosition = computed(() => {
    const list = this.rows() ?? [];
    const i = list.findIndex(r => r.id === this.detailId());
    return i >= 0 ? `${i + 1} sur ${list.length}` : '';
  });

  protected changeYear(e: Event): void {
    this.router.navigate(['/admin/rapport', (e.target as HTMLSelectElement).value, 'validation']);
  }

  protected setTab(t: Tab): void {
    this.tab.set(t);
    this.selected.set(new Set());
  }

  protected onTabKey(e: KeyboardEvent, i: number): void {
    const go: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 };
    if (!(e.key in go)) return;
    e.preventDefault();
    const t = (go[e.key] + TABS.length) % TABS.length;
    this.setTab(TABS[t].key);
    (e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[t]?.focus();
  }

  protected setText(sig: { set(v: string): void }, e: Event): void {
    sig.set((e.target as HTMLInputElement | HTMLSelectElement).value);
  }

  protected setRubrique(e: Event): void {
    this.rubrique.set((e.target as HTMLSelectElement).value as SectionCode | '');
  }

  protected resetFilters(): void {
    this.rubrique.set(''); this.auteur.set(''); this.axe.set(''); this.periode.set(''); this.query.set('');
  }

  protected toggle(e: { id: string; on: boolean }): void {
    this.selected.update(s => {
      const n = new Set(s);
      if (e.on) n.add(e.id); else n.delete(e.id);
      return n;
    });
  }

  protected toggleAll(e: { ids: string[]; on: boolean }): void {
    this.selected.update(s => {
      const n = new Set(s);
      e.ids.forEach(id => (e.on ? n.add(id) : n.delete(id)));
      return n;
    });
  }

  protected clearSelection(): void {
    this.selected.set(new Set());
  }

  // ── Actions ────────────────────────────────────────────────────────
  protected validate(r: ReportRecord): void {
    this.act(this.service.setRecordStatus(this.year(), r.id, 'VALIDE', null, this.me), r.id, `${r.intitule} : validé.`,
      () => this.service.setRecordStatus(this.year(), r.id, 'SOUMIS', null, this.me));
  }

  protected askReject(list: ReportRecord[]): void {
    if (list.length) this.rejecting.set(list);
  }

  protected confirmReject(motif: string): void {
    const list = this.rejecting();
    if (!list) return;
    this.rejecting.set(null);
    if (list.length === 1) {
      const r = list[0];
      this.act(this.service.setRecordStatus(this.year(), r.id, 'REJETE', motif, this.me), r.id, `${r.intitule} : rejeté, renvoyé à ${r.auteur}.`,
        () => this.service.setRecordStatus(this.year(), r.id, 'SOUMIS', null, this.me));
      return;
    }
    const ids = list.map(r => r.id);
    this.act(this.service.bulkStatus(this.year(), ids, 'REJETE', motif, this.me), null, `${plural(ids.length, 'ligne rejetée', 'lignes rejetées')} avec le même motif.`);
    this.selected.set(new Set());
  }

  protected bulkValidate(): void {
    const ids = this.bulkValidatable().map(r => r.id);
    if (!ids.length) return;
    this.act(this.service.bulkStatus(this.year(), ids, 'VALIDE', null, this.me), null, `${plural(ids.length, 'ligne validée', 'lignes validées')}.`);
    this.selected.set(new Set());
  }

  protected open(r: ReportRecord): void {
    this.detailId.set(r.id);
  }

  protected step(delta: number): void {
    const list = this.rows() ?? [];
    if (!list.length) return;
    const i = list.findIndex(r => r.id === this.detailId());
    const next = list[Math.min(list.length - 1, Math.max(0, (i < 0 ? 0 : i) + delta))];
    if (next) this.detailId.set(next.id);
  }

  /** Après une décision prise depuis le détail : on passe à la ligne suivante encore à traiter. */
  protected decideFromDetail(kind: 'validate' | 'reject'): void {
    const r = this.detailRow();
    if (!r) return;
    if (kind === 'reject') { this.askReject([r]); return; }
    this.validate(r);
  }

  private act(o: Observable<unknown>, id: string | null, success: string, undo?: () => Observable<unknown>): void {
    this.busy.set(true);
    o.subscribe({
      next: () => {
        this.busy.set(false);
        this.flash.set(id);
        setTimeout(() => { if (this.flash() === id) this.flash.set(null); }, 1700);
        this.refresh.update(n => n + 1);
        this.detailRefresh.update(n => n + 1);
        this.toast.success(success, undo ? {
          label: 'Annuler',
          run: () => undo().subscribe({
            next: () => { this.refresh.update(n => n + 1); this.detailRefresh.update(n => n + 1); this.toast.info('Action annulée : la ligne est de nouveau à valider.'); },
            error: err => this.toast.error(httpErrorMessage(err, 'L’annulation a échoué.')),
          }),
        } : undefined);
      },
      error: err => {
        this.busy.set(false);
        this.toast.error(err instanceof ReportUnavailableError ? 'Action indisponible : le serveur ne gère pas encore le rapport.' : httpErrorMessage(err, 'L’action a échoué.'));
      },
    });
  }
}
