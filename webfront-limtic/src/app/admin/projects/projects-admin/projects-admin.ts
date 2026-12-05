import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { ProjectStatus, ResearchProject } from '../../../models/project.model';
import { ProjectService } from '../../../services/project.service';
import { AuthService } from '../../../services/auth-service';
import {
  PROJECT_TYPES, STATUS_LABEL, TYPE_LABEL, dateRange, deliverables, fullName, isOverdue, statusOf,
} from '../../../projects/project-utils';
import { normalize } from '../../../researchers/researcher-labels';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminAccess } from '../../core/admin-access.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { plural } from '../../members/format';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat, DtTab } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { STATUS_TONE, VALIDATION_LABEL, VALIDATION_TONE, ValidationKey, isMine, isPublished, validationOf } from '../project-admin-labels';
import { ProjectForm } from '../project-form/project-form';
import { blankProject, projectErrors } from '../project-validation';

/**
 * Projets (/admin/projets) : tableau, création rapide ; un chercheur ne voit que ses projets. Un projet créé ou modifié
 * par un chercheur attend la validation de l'administration (Valider / Rejeter) avant d'apparaître sur le site.
 */
@Component({
  selector: 'app-projects-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, DataTable, DtCell, StatusPill, SidePanel, ConfirmDialog, ProjectForm],
  templateUrl: './projects-admin.html',
  styleUrl: './projects-admin.css',
})
export class ProjectsAdmin {
  private readonly service = inject(ProjectService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected readonly staff = inject(AdminAccess).isStaff();
  protected readonly rich = this.service.richFields;
  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });

  private readonly me = computed(() => {
    const u = this.auth.user();
    return u ? normalize(`${u.prenom} ${u.nom}`) : '';
  });
  private readonly all = signal<ResearchProject[] | null>(null);
  protected readonly rows = computed(() => {
    const list = this.all();
    return list && !this.staff ? list.filter(p => isMine(p, this.me())) : list;
  });
  protected readonly error = signal(false);

  protected readonly creating = signal<ResearchProject | null>(null);
  protected readonly submitted = signal(false);
  protected readonly busy = signal(false);
  protected readonly toDelete = signal<ResearchProject | null>(null);
  protected readonly toArchive = signal<ResearchProject | null>(null);
  protected readonly toReject = signal<ResearchProject | null>(null);
  protected readonly motif = signal('');
  protected readonly motifError = signal(false);

  private readonly now = new Date();
  protected readonly status = (p: ResearchProject) => statusOf(p, this.now);
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly tone = STATUS_TONE;
  protected readonly dates = dateRange;
  protected readonly fullName = fullName;
  protected readonly late = (p: ResearchProject) => deliverables(p).filter(d => isOverdue(d, this.now)).length;
  protected readonly validation = validationOf;
  protected readonly validationLabel = VALIDATION_LABEL;
  protected readonly validationTone = VALIDATION_TONE;

  protected readonly columns: DtColumn<ResearchProject>[] = [
    { key: 'projet', label: 'Projet', primary: true, hideable: false, width: 'lg', value: p => `${p.acronyme ?? ''} ${p.titre}`.trim() },
    { key: 'programme', label: 'Programme', width: 'md', value: p => p.programme },
    { key: 'coordinateur', label: 'Coordination', width: 'md', value: p => (p.coordinateur ? fullName(p.coordinateur) : null) },
    { key: 'dates', label: 'Période', width: 'md', value: p => p.dateDebut },
    { key: 'statut', label: 'Statut', width: 'sm', value: p => STATUS_LABEL[statusOf(p, this.now)] },
    { key: 'validation', label: 'Validation', width: 'sm', value: p => VALIDATION_LABEL[validationOf(p)] },
    { key: 'accueil', label: 'Mis en avant', width: 'sm', value: p => (p.featured ? 'Oui' : 'Non') },
    { key: 'type', label: 'Type', width: 'sm', visible: false, value: p => (p.type ? TYPE_LABEL[p.type] : null) },
    { key: 'retard', label: 'Livrables en retard', align: 'end', width: 'xs', visible: false, value: p => this.late(p) },
    { key: 'visibilite', label: 'Visibilité', width: 'sm', visible: false, value: p => (p.visibilite === 'PUBLIC' ? 'Publique' : 'Interne') },
  ];
  protected readonly tabs: DtTab[] = [{ key: 'en-cours', label: 'En cours' }, { key: 'a-venir', label: 'À venir' }, { key: 'termines', label: 'Terminés' }];
  protected readonly tabMatch = (p: ResearchProject, tab: string) =>
    statusOf(p, this.now) === ({ 'en-cours': 'EN_COURS', 'a-venir': 'A_VENIR', termines: 'TERMINE' } as Record<string, ProjectStatus>)[tab];
  protected readonly filters = computed<DtFilter<ResearchProject>[]>(() => {
    const programmes = [...new Set((this.rows() ?? []).map(p => p.programme).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'fr'));
    return [
      { key: 'validation', label: 'Validation', options: (['SOUMIS', 'BROUILLON', 'VALIDE'] as ValidationKey[]).map(v => ({ value: v, label: VALIDATION_LABEL[v] })),
        match: (p, v) => validationOf(p) === v },
      { key: 'type', label: 'Type', options: PROJECT_TYPES.map(t => ({ value: t, label: TYPE_LABEL[t] })), match: (p, v) => p.type === v },
      { key: 'programme', label: 'Programme', options: programmes.map(x => ({ value: x, label: x })), match: (p, v) => p.programme === v },
      { key: 'axe', label: 'Axe', options: this.options().axes.map(a => ({ value: a.slug, label: a.nom })), match: (p, v) => p.axes.some(a => a.slug === v) },
    ];
  });
  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (p: ResearchProject) => boolean) => (rows ? rows.filter(f).length : undefined);
    return [
      ...(this.staff ? [{ label: 'À valider', icon: 'clock', value: n(p => validationOf(p) === 'SOUMIS'), apply: { filters: { validation: 'SOUMIS' } } } as DtStat] : []),
      { label: 'En cours', icon: 'flask', value: n(p => statusOf(p, this.now) === 'EN_COURS'), apply: { tab: 'en-cours' } },
      { label: 'Mis en avant sur l’accueil', icon: 'home', value: n(p => p.featured) },
      { label: 'Livrables en retard', icon: 'flag', value: rows ? rows.reduce((s, p) => s + this.late(p), 0) : undefined },
      { label: 'Sans image', icon: 'alert', value: n(p => !p.imageUrl) },
    ];
  });
  protected readonly primary = (): DtPrimary => ({ key: 'view', label: 'Voir' });
  protected readonly actions = computed<DtAction<ResearchProject>[]>(() => [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'public', label: 'Voir la page publique', icon: 'external', when: p => p.visibilite === 'PUBLIC' && !p.archive && isPublished(p) },
    ...(this.staff ? [
      { key: 'validate', label: 'Valider et publier', icon: 'check', when: (p: ResearchProject) => validationOf(p) === 'SOUMIS' } as DtAction<ResearchProject>,
      { key: 'reject', label: 'Rejeter', icon: 'close', when: (p: ResearchProject) => validationOf(p) === 'SOUMIS' } as DtAction<ResearchProject>,
      { key: 'feature', label: 'Mettre en avant sur l’accueil', icon: 'home', when: (p: ResearchProject) => !p.featured } as DtAction<ResearchProject>,
      { key: 'unfeature', label: 'Retirer de l’accueil', icon: 'home', when: (p: ResearchProject) => p.featured } as DtAction<ResearchProject>,
      { key: 'duplicate', label: 'Dupliquer', icon: 'copy' } as DtAction<ResearchProject>,
      ...(this.rich ? [{ key: 'archive', label: 'Archiver', icon: 'archive' } as DtAction<ResearchProject>] : []),
      { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true } as DtAction<ResearchProject>,
    ] : []),
  ]);
  protected readonly key = (p: ResearchProject) => p.id;

  /** Le back refuse encore l'administrateur sur /api/moderateur/* (docs/backend-todo.md, Y-3). */
  private message(err: unknown, fallback: string): string {
    return (err as { status?: number })?.status === 403 && this.staff && !this.rich
      ? 'Action temporairement réservée aux chercheurs : correction en cours côté serveur.'
      : httpErrorMessage(err, fallback);
  }
  protected readonly label = (p: ResearchProject) => p.acronyme ?? p.titre;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.all.set(null);
    this.error.set(false);
    this.service.adminList().subscribe({
      next: list => this.all.set([...list].sort((a, b) => b.dateDebut.localeCompare(a.dateDebut))),
      error: () => { this.all.set([]); this.error.set(true); },
    });
  }

  protected open(p: ResearchProject): void {
    this.router.navigate(['/admin/projets', p.id]);
  }

  // ── Création rapide ────────────────────────────────────────────────
  protected openCreate(): void {
    this.submitted.set(false);
    this.creating.set(blankProject());
  }

  protected create(): void {
    const draft = this.creating();
    this.submitted.set(true);
    if (!draft || Object.keys(projectErrors(draft, this.rich)).length) return;
    this.busy.set(true);
    this.service.save(draft).subscribe({
      next: saved => {
        this.busy.set(false);
        this.creating.set(null);
        this.toast.success(this.staff
          ? `Projet « ${saved.acronyme ?? saved.titre} » créé : ajoutez l’équipe, les partenaires et les lots de travail.`
          : `Projet « ${saved.acronyme ?? saved.titre} » créé et soumis à la validation de l’administration : complétez l’équipe, les partenaires et les lots de travail.`);
        this.router.navigate(['/admin/projets', saved.id, 'modifier']);
      },
      error: err => { this.busy.set(false); this.toast.error(this.message(err, 'La création du projet a échoué.')); },
    });
  }

  // ── Actions ────────────────────────────────────────────────────────
  protected onAction(e: DtActionEvent<ResearchProject>): void {
    const p = e.row;
    switch (e.key) {
      case 'view': this.open(p); break;
      case 'edit': this.router.navigate(['/admin/projets', p.id, 'modifier']); break;
      case 'public': window.open(`/projets/${p.slug}`, '_blank', 'noopener'); break;
      case 'feature': this.setFeatured(p, true); break;
      case 'unfeature': this.setFeatured(p, false); break;
      case 'duplicate': this.duplicate(p); break;
      case 'archive': this.toArchive.set(p); break;
      case 'validate': this.validate(p); break;
      case 'reject': this.motif.set(''); this.motifError.set(false); this.toReject.set(p); break;
      case 'delete': this.toDelete.set(p); break;
    }
  }

  private replace(p: ResearchProject): void {
    this.all.update(list => list?.map(x => (x.id === p.id ? p : x)) ?? null);
  }

  private setFeatured(p: ResearchProject, featured: boolean): void {
    const name = p.acronyme ?? p.titre;
    this.service.save({ ...p, featured }).subscribe({
      next: saved => {
        this.replace(saved);
        this.toast.success(featured ? `« ${name} » est mis en avant sur la page d’accueil.` : `« ${name} » n’est plus mis en avant.`, {
          label: 'Annuler', run: () => this.setFeatured(saved, !featured),
        });
      },
      error: err => this.toast.error(this.message(err, 'La modification a échoué.')),
    });
  }

  private duplicate(p: ResearchProject): void {
    const copy: ResearchProject = {
      ...structuredClone(p), id: 0, titre: `${p.titre} (copie)`, slug: `${p.slug}-copie`, featured: false, visibilite: 'INTERNE',
      lots: p.lots.map(l => ({ ...l, id: -l.id, livrables: l.livrables.map(d => ({ ...d, id: -d.id, statut: 'A_FAIRE' as const, avancement: null })) })),
    };
    this.service.save(copy).subscribe({
      next: saved => {
        this.toast.success(`Copie créée (interne) : « ${saved.titre} ».`);
        this.router.navigate(['/admin/projets', saved.id, 'modifier']);
      },
      error: err => this.toast.error(this.message(err, 'La duplication a échoué.')),
    });
  }

  // ── Validation par l'administration ────────────────────────────────
  private validate(p: ResearchProject): void {
    this.service.validate(p.id).subscribe({
      next: saved => {
        this.replace(saved);
        this.toast.success(`« ${saved.acronyme ?? saved.titre} » validé : il est publié sur le site.`);
      },
      error: err => this.toast.error(httpErrorMessage(err, 'La validation du projet a échoué.')),
    });
  }

  protected confirmReject(): void {
    const p = this.toReject();
    if (!p) return;
    const motif = this.motif().trim();
    if (!motif) { this.motifError.set(true); return; }
    this.busy.set(true);
    this.service.reject(p.id, motif).subscribe({
      next: saved => {
        this.busy.set(false);
        this.toReject.set(null);
        this.replace(saved);
        this.toast.success(`« ${saved.acronyme ?? saved.titre} » rejeté : le motif est affiché à son auteur.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'Le rejet du projet a échoué.')); },
    });
  }

  protected confirmArchive(): void {
    const p = this.toArchive();
    if (!p) return;
    this.busy.set(true);
    this.service.save({ ...p, archive: true, featured: false }).subscribe({
      next: () => {
        this.busy.set(false);
        this.toArchive.set(null);
        this.all.update(list => list?.filter(x => x.id !== p.id) ?? null);
        this.toast.success(`« ${p.acronyme ?? p.titre} » archivé : il n’apparaît plus sur le site.`);
      },
      error: err => { this.busy.set(false); this.toast.error(this.message(err, 'L’archivage a échoué.')); },
    });
  }

  protected confirmDelete(): void {
    const p = this.toDelete();
    if (!p) return;
    this.busy.set(true);
    this.service.remove(p.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.all.update(list => list?.filter(x => x.id !== p.id) ?? null);
        this.toast.success(`Projet « ${p.acronyme ?? p.titre} » supprimé.`);
      },
      error: err => { this.busy.set(false); this.toast.error(this.message(err, 'La suppression a échoué.')); },
    });
  }

  protected deleteMany(list: ResearchProject[]): void {
    forkJoin(list.map(p => this.service.remove(p.id).pipe(catchError(() => of('error' as const))))).subscribe(results => {
      const failed = results.filter(r => r === 'error').length;
      if (list.length - failed) this.toast.success(`${plural(list.length - failed, 'projet supprimé', 'projets supprimés')}.`);
      if (failed) this.toast.error(`${plural(failed, 'suppression a échoué', 'suppressions ont échoué')}.`);
      this.load();
    });
  }
}
