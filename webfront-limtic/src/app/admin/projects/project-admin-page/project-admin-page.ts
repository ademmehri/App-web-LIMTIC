import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { Deliverable, DeliverableStatus, ResearchProject } from '../../../models/project.model';
import { ProjectService } from '../../../services/project.service';
import { AuthService } from '../../../services/auth-service';
import { DELIVERABLE_LABEL, DELIVERABLE_STATUSES, deliverables, fullName, isOverdue, team } from '../../../projects/project-utils';
import { normalize } from '../../../researchers/researcher-labels';
import { BrowserActions } from '../../../researchers/browser-actions';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminAccess } from '../../core/admin-access.service';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { PillTone, StatusPill } from '../../ui/status-pill/status-pill';
import { DeliverablesCalendar } from '../deliverables-calendar/deliverables-calendar';
import { DeliverableMove, DeliverablesKanban } from '../deliverables-kanban/deliverables-kanban';
import { DeliverableDraft, DeliverableForm, deliverableErrors } from '../deliverable-form/deliverable-form';
import { ProjectProperties } from '../project-properties/project-properties';
import { DeliverableRow, VALIDATION_LABEL, VALIDATION_TONE, dueLabel, isMine, isPublished, validationOf } from '../project-admin-labels';
import { newId } from '../work-packages-editor/work-packages-editor';

type View = 'tableau' | 'kanban' | 'calendrier';
type Sort = 'echeance' | 'titre' | 'statut';

const VIEWS: { key: View; label: string; icon: 'table' | 'kanban' | 'calendar' }[] = [
  { key: 'tableau', label: 'Tableau', icon: 'table' },
  { key: 'kanban', label: 'Kanban', icon: 'kanban' },
  { key: 'calendrier', label: 'Calendrier', icon: 'calendar' },
];
const DELIVERABLE_TONE: Record<DeliverableStatus, PillTone> = { A_FAIRE: 'neutral', EN_COURS: 'teal', EN_REVUE: 'warning', TERMINE: 'forest' };

/** Page d'un projet dans l'administration (/admin/projets/:id) : propriétés et livrables (tableau, Kanban, calendrier). */
@Component({
  selector: 'app-project-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Icon, Avatar, StatusPill, DataTable, DtCell, SidePanel, ConfirmDialog, ProjectProperties, DeliverablesKanban,
    DeliverablesCalendar, DeliverableForm,
  ],
  templateUrl: './project-admin-page.html',
  styleUrls: ['./project-admin-page.css', './project-admin-toolbar.css'],
  host: { '(document:click)': 'onDocumentClick($event)', '(document:keydown.escape)': 'menuOpen.set(false)' },
})
export class ProjectAdminPage {
  private readonly service = inject(ProjectService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly actions = inject(BrowserActions);
  private readonly doc = inject(DOCUMENT);
  private readonly id = Number(this.route.snapshot.paramMap.get('id'));

  protected readonly staff = inject(AdminAccess).isStaff();
  protected readonly rich = this.service.richFields;
  protected readonly now = new Date();
  protected readonly views = VIEWS;
  protected readonly statuses = DELIVERABLE_STATUSES;
  protected readonly fullName = fullName;
  protected readonly dueLabel = dueLabel;

  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly project = signal<ResearchProject | null>(null);
  protected readonly view = signal<View>((['tableau', 'kanban', 'calendrier'] as View[]).find(v => v === this.route.snapshot.queryParamMap.get('vue')) ?? 'kanban');
  protected readonly query = signal('');
  protected readonly lotFilter = signal<number | null>(null);
  protected readonly ownerFilter = signal('');
  protected readonly sort = signal<Sort>('echeance');
  protected readonly filterOpen = signal(false);
  protected readonly menuOpen = signal(false);
  protected readonly copied = signal(false);

  protected readonly draft = signal<DeliverableDraft | null>(null);
  protected readonly submitted = signal(false);
  protected readonly busy = signal(false);
  protected readonly toDelete = signal<DeliverableRow | null>(null);
  protected readonly confirmProjectDelete = signal(false);
  protected readonly rejecting = signal(false);
  protected readonly motif = signal('');
  protected readonly motifError = signal(false);
  protected readonly validation = validationOf;
  protected readonly validationLabel = VALIDATION_LABEL;
  protected readonly validationTone = VALIDATION_TONE;
  protected readonly published = isPublished;

  private readonly me = computed(() => {
    const u = this.auth.user();
    return u ? normalize(`${u.prenom} ${u.nom}`) : '';
  });
  protected readonly canEdit = computed(() => {
    const p = this.project();
    return !!p && (this.staff || isMine(p, this.me()));
  });
  protected readonly people = computed(() => (this.project() ? team(this.project()!) : []));
  protected readonly all = computed<DeliverableRow[]>(() => (this.project() ? deliverables(this.project()!) : []));
  protected readonly owners = computed(() => [...new Set(this.all().map(d => (d.responsable ? fullName(d.responsable) : '')).filter(Boolean))].sort());
  protected readonly filterCount = computed(() => (this.lotFilter() !== null ? 1 : 0) + (this.ownerFilter() ? 1 : 0));
  protected readonly rows = computed(() => {
    const q = normalize(this.query().trim());
    const lot = this.lotFilter();
    const owner = this.ownerFilter();
    const list = this.all().filter(d =>
      (!q || normalize(`${d.titre} ${d.lot.titre} ${d.lot.code ?? ''}`).includes(q))
      && (lot === null || d.lot.id === lot)
      && (!owner || (d.responsable && fullName(d.responsable) === owner)));
    const s = this.sort();
    return list.sort((a, b) => s === 'titre' ? a.titre.localeCompare(b.titre, 'fr')
      : s === 'statut' ? DELIVERABLE_STATUSES.indexOf(a.statut) - DELIVERABLE_STATUSES.indexOf(b.statut)
        : (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999'));
  });

  // ── Vue Tableau (data-table) ───────────────────────────────────────
  protected readonly columns: DtColumn<DeliverableRow>[] = [
    { key: 'titre', label: 'Livrable', primary: true, hideable: false, width: 'lg', value: d => d.titre },
    { key: 'lot', label: 'Lot', width: 'md', value: d => `${d.lot.code ?? ''} ${d.lot.titre}`.trim() },
    { key: 'echeance', label: 'Échéance', width: 'sm', value: d => d.echeance },
    { key: 'statut', label: 'Statut', width: 'sm', value: d => DELIVERABLE_LABEL[d.statut] },
    { key: 'avancement', label: 'Avancement', align: 'end', width: 'xs', value: d => d.avancement },
    { key: 'responsable', label: 'Responsable', width: 'md', value: d => (d.responsable ? fullName(d.responsable) : null) },
    { key: 'public', label: 'Visibilité', width: 'sm', value: d => (d.public ? 'Publique' : 'Interne') },
  ];
  protected readonly tableFilters = computed<DtFilter<DeliverableRow>[]>(() => [
    { key: 'statut', label: 'Statut', options: DELIVERABLE_STATUSES.map(s => ({ value: s, label: DELIVERABLE_LABEL[s] })), match: (d, v) => d.statut === v },
    { key: 'lot', label: 'Lot', options: (this.project()?.lots ?? []).map(l => ({ value: String(l.id), label: l.code ?? l.titre })), match: (d, v) => String(d.lot.id) === v },
  ]);
  protected readonly primary = (): DtPrimary => ({ key: 'edit', label: 'Modifier' });
  protected readonly rowActions = computed<DtAction<DeliverableRow>[]>(() => (this.canEdit() ? [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true },
  ] : []));
  protected readonly rowKey = (d: DeliverableRow) => d.id;
  protected readonly rowLabel = (d: DeliverableRow) => d.titre;
  protected readonly late = (d: DeliverableRow) => isOverdue(d, this.now);
  protected readonly pillLabel = (d: DeliverableRow) => DELIVERABLE_LABEL[d.statut];
  protected readonly pillTone = (d: DeliverableRow) => DELIVERABLE_TONE[d.statut];

  constructor() {
    this.service.adminGet(this.id).subscribe({
      next: p => { this.project.set(p); this.loading.set(false); },
      error: () => { this.notFound.set(true); this.loading.set(false); },
    });
  }

  protected setView(v: View): void {
    this.view.set(v);
    this.router.navigate([], { relativeTo: this.route, queryParams: { vue: v === 'kanban' ? null : v }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected onViewKey(event: KeyboardEvent, i: number): void {
    const next = ({ ArrowRight: i + 1, ArrowLeft: i - 1 } as Record<string, number>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const v = VIEWS[(next + VIEWS.length) % VIEWS.length];
    this.setView(v.key);
    (this.doc.getElementById(`view-${v.key}`) as HTMLElement | null)?.focus();
  }

  protected clearFilters(): void {
    this.lotFilter.set(null);
    this.ownerFilter.set('');
  }

  protected onDocumentClick(event: MouseEvent): void {
    const t = event.target as HTMLElement;
    if (this.menuOpen() && !t.closest('.head-menu')) this.menuOpen.set(false);
    if (this.filterOpen() && !t.closest('.filter')) this.filterOpen.set(false);
  }

  protected async share(): Promise<void> {
    const p = this.project();
    if (!p) return;
    if (await this.actions.copy(`${this.doc.location?.origin ?? ''}/projets/${p.slug}`)) {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    }
  }

  protected setFeatured(featured: boolean): void {
    const p = this.project();
    this.menuOpen.set(false);
    if (!p) return;
    this.service.save({ ...p, featured }).subscribe({
      next: saved => {
        this.project.set(saved);
        this.toast.success(featured ? 'Projet mis en avant sur la page d’accueil.' : 'Projet retiré de la page d’accueil.');
      },
      error: err => this.toast.error(httpErrorMessage(err, 'La modification a échoué.')),
    });
  }

  // ── Validation par l'administration ────────────────────────────────
  protected validate(): void {
    const p = this.project();
    if (!p) return;
    this.busy.set(true);
    this.service.validate(p.id).subscribe({
      next: saved => {
        this.busy.set(false);
        this.project.set({ ...p, validation: saved.validation, motifRejet: saved.motifRejet });
        this.toast.success('Projet validé : il est publié sur le site.');
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'La validation du projet a échoué.')); },
    });
  }

  protected openReject(): void {
    this.motif.set('');
    this.motifError.set(false);
    this.rejecting.set(true);
  }

  protected confirmReject(): void {
    const p = this.project();
    const motif = this.motif().trim();
    if (!p) return;
    if (!motif) { this.motifError.set(true); return; }
    this.busy.set(true);
    this.service.reject(p.id, motif).subscribe({
      next: saved => {
        this.busy.set(false);
        this.rejecting.set(false);
        this.project.set({ ...p, validation: saved.validation, motifRejet: saved.motifRejet });
        this.toast.success('Projet rejeté : le motif est affiché à son auteur.');
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'Le rejet du projet a échoué.')); },
    });
  }

  protected deleteProject(): void {
    const p = this.project();
    if (!p) return;
    this.busy.set(true);
    this.service.remove(p.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(`Projet « ${p.acronyme ?? p.titre} » supprimé.`);
        this.router.navigate(['/admin/projets']);
      },
      error: err => { this.busy.set(false); this.confirmProjectDelete.set(false); this.toast.error(httpErrorMessage(err, 'La suppression a échoué.')); },
    });
  }

  // ── Livrables ──────────────────────────────────────────────────────
  protected openNew(statut: DeliverableStatus = 'A_FAIRE'): void {
    const lots = this.project()?.lots ?? [];
    this.submitted.set(false);
    this.draft.set({
      lotId: this.lotFilter() ?? lots[0]?.id ?? null,
      item: { id: newId(), titre: '', echeance: null, statut, avancement: null, responsable: null, public: true, piecesJointes: 0, commentaires: 0 },
    });
  }

  protected openEdit(d: DeliverableRow): void {
    if (!this.canEdit()) return;
    const { lot, ...item } = d;
    this.submitted.set(false);
    this.draft.set({ lotId: lot.id, item });
  }

  protected onTableAction(e: DtActionEvent<DeliverableRow>): void {
    if (e.key === 'edit') this.openEdit(e.row);
    else if (e.key === 'delete') this.toDelete.set(e.row);
  }

  protected saveDraft(): void {
    const d = this.draft();
    const p = this.project();
    this.submitted.set(true);
    if (!d || !p || d.lotId === null || Object.keys(deliverableErrors(d)).length) return;
    this.busy.set(true);
    this.service.saveDeliverable(p.id, d.lotId, d.item).subscribe({
      next: saved => {
        this.busy.set(false);
        this.draft.set(null);
        this.put(saved, d.lotId!);
        this.toast.success(d.item.id > 0 ? 'Livrable mis à jour.' : `Livrable « ${saved.titre} » ajouté.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’enregistrement du livrable a échoué.')); },
    });
  }

  /** Kanban : mise à jour immédiate, annulée si le serveur refuse. */
  protected onMove(m: DeliverableMove): void {
    const p = this.project();
    if (!p) return;
    const before = p;
    const avancement = m.statut === 'TERMINE' && m.item.avancement !== null ? 100 : m.item.avancement;
    const { lot, ...item } = m.item;
    this.put({ ...item, statut: m.statut, avancement }, lot.id);
    this.service.patchDeliverable(p.id, m.item.id, { statut: m.statut, avancement }).subscribe({
      error: err => {
        this.project.set(before);
        this.toast.error(httpErrorMessage(err, `Le livrable n’a pas pu être déplacé dans « ${DELIVERABLE_LABEL[m.statut]} ».`));
      },
    });
  }

  protected confirmDelete(): void {
    const d = this.toDelete();
    const p = this.project();
    if (!d || !p) return;
    this.busy.set(true);
    this.service.removeDeliverable(p.id, d.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.project.set({ ...p, lots: p.lots.map(l => ({ ...l, livrables: l.livrables.filter(x => x.id !== d.id) })) });
        this.toast.success(`Livrable « ${d.titre} » supprimé.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'La suppression a échoué.')); },
    });
  }

  /** Place le livrable dans son lot (et le retire de l'ancien). */
  private put(item: Deliverable, lotId: number): void {
    const p = this.project();
    if (!p) return;
    this.project.set({
      ...p,
      lots: p.lots.map(l => {
        const others = l.livrables.filter(x => x.id !== item.id);
        if (l.id !== lotId) return { ...l, livrables: others };
        const i = l.livrables.findIndex(x => x.id === item.id);
        return { ...l, livrables: i >= 0 ? l.livrables.map(x => (x.id === item.id ? item : x)) : [...others, item] };
      }),
    });
  }
}
