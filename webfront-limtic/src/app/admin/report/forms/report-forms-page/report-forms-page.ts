import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, filter, switchMap } from 'rxjs';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { AuthService } from '../../../../services/auth-service';
import { ReportService, ReportUnavailableError } from '../../../../services/report.service';
import { SectionCode, SectionRow } from '../../../../models/report.model';
import { LOADING, Loadable, toLoadable } from '../../../../researchers/loadable';
import { RECORD_STATE_LABEL, rightsFor, roleOf } from '../../../../report/campaign-rules';
import { identityInPreparation, rowPermissions } from '../../../../report/form-rules';
import { ReferenceList, SECTION_CONFIG, SECTION_ORDER } from '../../../../report/report-sections.config';
import { SECTION_COUNT, stateOf } from '../../../../report/report-sections';
import { AdminAccess } from '../../../core/admin-access.service';
import { MemberOptionsService } from '../../../core/member-options.service';
import { openImport } from '../../../import/import-link';
import { MemberKind } from '../../../members/member-form/member-form';
import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';
import { downloadBlob, toCsv } from '../../../ui/csv';
import { SidePanel } from '../../../ui/side-panel/side-panel';
import { ReportTabs } from '../../report-tabs/report-tabs';
import { plural, shortDay } from '../../report-format';
import { RejectDialog } from '../../validation/reject-dialog/reject-dialog';
import { SectionsNav } from '../sections-nav/sections-nav';
import { HeaderAction, SectionHeader } from '../section-header/section-header';
import { RowAction, SectionTable } from '../section-table/section-table';
import { FormSave, SectionFormPanel } from '../section-form-panel/section-form-panel';
import { SectionMemberPanel } from '../section-member-panel/section-member-panel';
import { NilSectionDialog } from '../nil-section-dialog/nil-section-dialog';
import { StructureIdentity } from '../structure-identity/structure-identity';
import { ResumeForm } from '../resume-form/resume-form';
import { BudgetForm } from '../budget-form/budget-form';

const dataOf = <T>(l: Loadable<T>): T | null => (l.status === 'ok' ? l.data : null);
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

const MEMBER_KIND: Partial<Record<SectionCode, MemberKind>> = { F3: 'chercheurs', F4: 'doctorants', F5: 'cadres', F6: 'masteriens' };
/** Rubriques liées sans formulaire intégrable : « Ajouter » ouvre l'écran d'origine. */
const ADD_ROUTE: Partial<Record<SectionCode, { route: string; hint: string }>> = {
  F7: { route: '/admin/publications/nouvelle', hint: '' },
  F9: { route: '/admin/publications/nouvelle', hint: '' },
  F13: { route: '/admin/doctorants', hint: 'Marquez le doctorant comme « Soutenu » depuis l’écran Doctorants.' },
  F14: { route: '/admin/masteriens', hint: 'Marquez le mastérien comme « Diplômé » depuis l’écran Mastériens.' },
  F15: { route: '/admin/evenements', hint: 'Créez l’événement en cochant « Organisé par le laboratoire ».' },
  F17: { route: '/admin/projets/nouveau', hint: '' },
};

type Pending =
  | { kind: 'reject'; row: SectionRow }
  | { kind: 'remove'; row: SectionRow }
  | { kind: 'neant' }
  | null;

/**
 * « Formulaires » (/admin/rapport/:annee/formulaires/:code) : les 18 rubriques du rapport dans un seul écran.
 * Les rubriques liées aux données du site les affichent (filtrées sur l'année) ; les rubriques propres au
 * rapport se saisissent ici. Chaque ligne suit son cycle (brouillon, soumis, validé, verrouillé, rejeté).
 */
@Component({
  selector: 'app-report-forms-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Icon, ConfirmDialog, SidePanel, ReportTabs, RejectDialog, SectionsNav, SectionHeader, SectionTable, SectionFormPanel,
    SectionMemberPanel, NilSectionDialog, StructureIdentity, ResumeForm, BudgetForm,
  ],
  templateUrl: './report-forms-page.html',
  styleUrls: ['./report-forms-page.css', './report-forms-preview.css'],
})
export class ReportFormsPage {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly access = inject(AdminAccess);
  private readonly formPanel = viewChild(SectionFormPanel);

  protected readonly currentYear = new Date().getFullYear();
  protected readonly me = (() => {
    const u = inject(AuthService).user();
    return u ? `${u.prenom} ${u.nom}`.trim() : '';
  })();
  protected readonly role = computed(() => roleOf(this.access.role()));
  protected readonly rights = computed(() => rightsFor(this.role()));
  protected readonly staff = computed(() => this.rights().seeAll);

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly year = computed(() => {
    const y = Number(this.params().get('annee'));
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : this.currentYear;
  });
  protected readonly code = computed<SectionCode | null>(() => {
    const c = (this.params().get('code') ?? '').toUpperCase() as SectionCode;
    return SECTION_ORDER.includes(c) ? c : null;
  });
  protected readonly config = computed(() => (this.code() ? SECTION_CONFIG.get(this.code()!)! : null));

  /** Lignes signalées par les contrôles : `?lignes=a,b` filtre le tableau, `?ligne=a` ouvre la ligne. */
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly focusIds = computed(() => {
    const q = this.query();
    const list = q.get('lignes') ?? q.get('ligne');
    return list ? new Set(list.split(',').filter(Boolean)) : null;
  });
  private openedFor = '';

  private readonly refresh = signal(0);
  protected readonly busy = signal(false);
  protected readonly pending = signal<Pending>(null);
  protected readonly panel = signal<{ row: SectionRow | null; readOnly: boolean } | null>(null);
  protected readonly member = signal<{ kind: MemberKind; id: number | null } | null>(null);
  protected readonly preview = signal(false);

  private readonly campaignState = this.load(y => this.service.campaign(y));
  private readonly progressState = this.load(y => this.service.progress(y, this.me));
  private lastRows = '';
  private readonly rowsState = toSignal(
    toObservable(computed(() => ({ y: this.year(), c: this.code(), r: this.refresh(), role: this.access.role() }))).pipe(
      filter(k => !!k.c),
      switchMap(k => {
        const id = `${k.y}|${k.c}|${k.role}`;
        const fresh = id !== this.lastRows;
        this.lastRows = id;
        return this.service.sectionRows(k.y, k.c!, this.me, !rightsFor(roleOf(k.role)).seeAll).pipe(toLoadable(), filter(l => fresh || l.status !== 'loading'));
      }),
    ),
    { initialValue: LOADING as Loadable<SectionRow[]> },
  );
  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: null });

  protected readonly unavailable = computed(() => !this.service.available || this.campaignState().status === 'error');
  protected readonly campaign = computed(() => dataOf(this.campaignState()));
  protected readonly status = computed(() => this.campaign()?.statut ?? 'PREPARATION');
  /** En préparation, seule la fiche d'identité (F1) reste ouverte, au directeur, qui la soumet et la valide. */
  protected readonly identityOpen = computed(() => identityInPreparation(this.code(), this.role(), this.status()));
  protected readonly readOnly = computed(() => this.year() < this.currentYear || this.status() === 'CLOTUREE'
    || (this.status() === 'PREPARATION' && !this.identityOpen()));
  protected readonly lockNotice = computed(() => {
    const c = this.campaign();
    if (!c) return null;
    if (c.statut === 'CLOTUREE') return `Campagne ${c.annee} clôturée : les rubriques sont verrouillées et consultables en lecture seule.`;
    if (c.statut === 'PREPARATION' && this.identityOpen()) return `Campagne ${c.annee} en préparation : vérifiez la fiche d’identité, soumettez-la puis validez-la.`;
    if (c.statut === 'PREPARATION') return `La saisie de la campagne ${c.annee} n’est pas encore ouverte${c.ouverture ? ` (ouverture prévue le ${shortDay(c.ouverture)})` : ''} : lecture seule.`;
    if (this.year() < this.currentYear) return `Rapport ${c.annee} : année passée, lecture seule.`;
    if (c.statut === 'REVUE') return 'Campagne en revue : seules les lignes rejetées peuvent encore être corrigées et soumises.';
    return null;
  });

  private readonly allSections = computed(() => dataOf(this.progressState())?.sections ?? null);
  /** Un chercheur ne voit que ses rubriques (lignes à lui ou rubrique dont il est responsable). */
  protected readonly sections = computed(() => {
    const all = this.allSections();
    if (!all || this.staff()) return all;
    return all.filter(s => s.mesLignes > 0 || norm(s.responsable?.nom ?? '') === norm(this.me));
  });
  protected readonly progress = computed(() => this.allSections()?.find(s => s.code === this.code()) ?? null);
  protected readonly rows = computed(() => dataOf(this.rowsState()));
  protected readonly rowsError = computed(() => this.rowsState().status === 'error');
  protected readonly tableRows = computed(() => {
    const rows = this.rows();
    const ids = this.focusIds();
    return rows && ids ? rows.filter(r => ids.has(r.id)) : rows;
  });
  protected readonly linked = computed(() => this.config()?.source.kind === 'site');
  protected readonly responsible = computed(() => norm(this.progress()?.responsable?.nom ?? '') === norm(this.me));

  protected readonly canAdd = computed(() => {
    const c = this.config();
    if (!c || c.disposition !== 'table' || this.readOnly() || this.status() === 'REVUE' || this.progress()?.neant) return false;
    if (c.source.kind === 'site') return this.staff() || (this.code() === 'F7' || this.code() === 'F9');
    return true;
  });
  protected readonly canEditForm = computed(() => this.rights().steps || this.responsible());

  protected readonly permissions = (row: SectionRow) => rowPermissions(row, this.rights(), this.role(), this.status(), this.readOnly(), this.linked(), this.code());

  protected readonly formRow = computed(() => this.rows()?.[0] ?? null);
  protected readonly lists = computed<Partial<Record<ReferenceList, string[]>>>(() => {
    const o = this.options();
    const etabs = new Set<string>();
    o?.researchers.forEach(r => r.etablissement && etabs.add(r.etablissement));
    return {
      etablissements: [...etabs].sort((a, b) => a.localeCompare(b, 'fr')),
      chercheurs: (o?.people ?? []).map(p => p.name).sort((a, b) => a.localeCompare(b, 'fr')),
    };
  });

  protected readonly todo = computed(() => (this.sections() ?? [])
    .map(s => ({ s, state: stateOf(s), c: SECTION_CONFIG.get(s.code)! }))
    .filter(x => x.state !== 'COMPLETE' && x.state !== 'NEANT')
    .slice(0, 6));
  protected readonly sectionCount = SECTION_COUNT;

  protected readonly previewRows = computed(() => (this.rows() ?? []).filter(r => r.etat === 'VALIDE' || r.etat === 'VERROUILLE'));
  protected readonly previewColumns = computed(() => this.config()?.colonnes.liste ?? []);
  protected readonly stateLabel = RECORD_STATE_LABEL;
  protected readonly shortDay = shortDay;

  constructor() {
    effect(() => {
      const id = this.query().get('ligne');
      const rows = this.rows();
      if (!id || !rows || this.openedFor === id) return;
      const row = rows.find(r => r.id === id);
      if (!row) return;
      this.openedFor = id;
      untracked(() => this.openRow(row));
    });
  }

  /** Ouvre la ligne demandée par un contrôle : fiche du membre, formulaire de saisie ou ligne seule dans le tableau. */
  private openRow(row: SectionRow): void {
    const kind = MEMBER_KIND[row.code];
    if (kind && row.origine && typeof row.origine.id === 'number') { this.member.set({ kind, id: row.origine.id }); return; }
    if (!this.linked()) this.panel.set({ row, readOnly: !this.permissions(row).edit });
  }

  protected showAll(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { lignes: null, ligne: null }, queryParamsHandling: 'merge' });
  }

  // ── Navigation ─────────────────────────────────────────────────────
  protected go(code: SectionCode): void {
    this.router.navigate(['/admin/rapport', this.year(), 'formulaires', code]);
  }

  protected changeYear(e: Event): void {
    const y = (e.target as HTMLSelectElement).value;
    this.router.navigate(this.code() ? ['/admin/rapport', y, 'formulaires', this.code()] : ['/admin/rapport', y, 'formulaires']);
  }

  // ── En-tête ────────────────────────────────────────────────────────
  protected onHeader(a: HeaderAction): void {
    const code = this.code();
    const c = this.config();
    if (!code || !c) return;
    switch (a) {
      case 'add': return this.add(code);
      case 'import': if (c.importType) openImport(this.router, c.importType, this.router.url); return;
      case 'export': return this.exportCsv();
      case 'neant': this.pending.set({ kind: 'neant' }); return;
      case 'remind': return this.remind();
      case 'preview': this.preview.set(true); return;
    }
  }

  protected add(code: SectionCode): void {
    const c = SECTION_CONFIG.get(code)!;
    if (c.source.kind === 'saisie') { this.panel.set({ row: null, readOnly: false }); return; }
    const kind = MEMBER_KIND[code];
    if (kind) { this.member.set({ kind, id: null }); return; }
    const target = ADD_ROUTE[code];
    if (target) {
      if (target.hint) this.toast.info(target.hint);
      this.router.navigate([target.route]);
    }
  }

  private exportCsv(): void {
    const c = this.config()!;
    const cols = c.colonnes.liste.filter(x => x.kind !== 'cin' || this.staff());
    const rows = (this.rows() ?? []).map(r => [
      ...cols.map(x => (x.kind === 'cin' ? (r.cellules[x.key] ? `•••• ${r.cellules[x.key]!.slice(-4)}` : '') : x.kind === 'file' ? r.pieceJointe?.url ?? '' : r.cellules[x.key])),
      RECORD_STATE_LABEL[r.etat],
    ]);
    downloadBlob(toCsv([...cols.map(x => x.label), 'État'], rows), `rapport-${this.year()}-${c.code}.csv`);
  }

  private remind(): void {
    const p = this.progress();
    if (!p?.responsable) return;
    this.run(this.service.reminders(this.year(), { destinataires: [p.responsable.nom], message: `Merci de compléter la rubrique ${p.code} du rapport ${this.year()}.` }),
      `Relance envoyée à ${p.responsable.nom}.`);
  }

  protected confirmNeant(motif: string | null): void {
    const p = this.progress();
    if (!p) return;
    const value = !p.neant;
    this.run(this.service.setNeant(this.year(), p.code, value, motif), value ? `${p.code} marquée « Néant cette année ».` : `${p.code} : marquage « Néant » retiré.`, () => this.pending.set(null));
  }

  // ── Lignes ─────────────────────────────────────────────────────────
  protected onRow(e: { key: RowAction; row: SectionRow }): void {
    const { key, row } = e;
    const y = this.year();
    switch (key) {
      case 'edit': this.panel.set({ row, readOnly: false }); return;
      case 'view':
        if (this.linked() && row.origine) { this.router.navigateByUrl(row.origine.route); return; }
        this.panel.set({ row, readOnly: true }); return;
      case 'complete': {
        if (!this.linked()) { this.panel.set({ row, readOnly: false }); return; }
        const kind = MEMBER_KIND[row.code];
        if (kind && row.origine && typeof row.origine.id === 'number') { this.member.set({ kind, id: row.origine.id }); return; }
        if (row.origine) this.router.navigateByUrl(row.origine.route);
        return;
      }
      case 'open': if (row.origine) this.router.navigateByUrl(row.origine.route); return;
      case 'submit': this.run(this.service.setRecordStatus(y, row.id, 'SOUMIS', null, this.me), `${row.intitule} : soumis pour validation.`); return;
      case 'withdraw': this.run(this.service.setRecordStatus(y, row.id, 'BROUILLON', null, this.me), `${row.intitule} : retiré, de nouveau en brouillon.`); return;
      case 'validate': this.run(this.service.setRecordStatus(y, row.id, 'VALIDE', null, this.me), `${row.intitule} : validé.`); return;
      case 'reject': this.pending.set({ kind: 'reject', row }); return;
      case 'remove': this.pending.set({ kind: 'remove', row }); return;
    }
  }

  protected confirmReject(motif: string): void {
    const p = this.pending();
    if (p?.kind !== 'reject') return;
    this.run(this.service.setRecordStatus(this.year(), p.row.id, 'REJETE', motif, this.me), `${p.row.intitule} : rejeté, renvoyé en brouillon.`, () => this.pending.set(null));
  }

  protected confirmRemove(): void {
    const p = this.pending();
    if (p?.kind !== 'remove') return;
    this.run(this.service.deleteFormRecord(this.year(), p.row.code, p.row.id), `${p.row.intitule} : supprimé.`, () => this.pending.set(null));
  }

  protected saveForm(s: FormSave): void {
    const code = this.code();
    const row = this.panel()?.row ?? null;
    if (!code) return;
    const valeurs = { ...s.valeurs };
    for (const [key, file] of Object.entries(s.fichiers)) valeurs[key] = typeof URL !== 'undefined' ? URL.createObjectURL(file) : null;
    this.run(this.service.saveFormRecord(this.year(), code, valeurs, row?.id ?? null, this.me),
      row ? (row.etat === 'VALIDE' ? 'Ligne enregistrée : elle repasse en attente de validation.' : 'Ligne enregistrée.') : 'Ligne ajoutée en brouillon : soumettez-la quand elle est prête.',
      () => { this.formPanel()?.markSaved(); this.panel.set(null); });
  }

  protected submitForm(): void {
    const r = this.formRow();
    if (r) this.run(this.service.setRecordStatus(this.year(), r.id, 'SOUMIS', null, this.me), `${this.code()} soumise pour validation.`);
  }

  protected memberSaved(): void {
    this.member.set(null);
    this.refresh.update(n => n + 1);
  }

  protected reload(): void {
    this.refresh.update(n => n + 1);
  }

  private run(o: Observable<unknown>, success: string, after?: () => void): void {
    this.busy.set(true);
    o.subscribe({
      next: () => { this.busy.set(false); after?.(); this.toast.success(success); this.refresh.update(n => n + 1); },
      error: err => {
        this.busy.set(false);
        this.toast.error(err instanceof ReportUnavailableError ? 'Action indisponible : le serveur ne gère pas encore le rapport.'
          : err instanceof Error && err.message === 'verrouillee' ? 'La campagne n’accepte pas de modification à cette étape.'
          : httpErrorMessage(err, 'L’action a échoué.'));
      },
    });
  }

  /** Chargement par année ; après une action, les données restent affichées jusqu'à la réponse. */
  private load<T>(fn: (year: number) => Observable<T>) {
    let last = -1;
    return toSignal(toObservable(computed(() => ({ y: this.year(), r: this.refresh() }))).pipe(switchMap(k => {
      const fresh = k.y !== last;
      last = k.y;
      return fn(k.y).pipe(toLoadable(), filter(l => fresh || l.status !== 'loading'));
    })), { initialValue: LOADING as Loadable<T> });
  }

  protected readonly plural = plural;
  protected readonly years = computed(() => [...new Set([this.currentYear, this.year(), this.currentYear - 1])].sort((a, b) => b - a));
}
