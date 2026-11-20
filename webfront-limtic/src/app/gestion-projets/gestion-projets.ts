import {
  Component, OnInit, OnDestroy,
  ViewEncapsulation, ChangeDetectionStrategy, ChangeDetectorRef,
  Output, EventEmitter, inject,
} from '@angular/core';
import { CommonModule }       from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { Project, ProjectDto } from '../models/moderator.model';
import { ModeratorService } from '../services/moderator';
import { ToastService, httpErrorMessage } from '../shared/toast/toast.service';
import { Icon } from '../shared/icon/icon';
import { AdminAccess } from '../admin/core/admin-access.service';


@Component({
  selector: 'app-gestion-projets',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, Icon],
  templateUrl: './gestion-projets.html',
  styleUrls: [
    '../admin/ui/gestion-page.css', '../admin/ui/gestion-table.css',
    '../admin/ui/gestion-forms.css', '../admin/ui/gestion-dialogs.css',
  ],
  encapsulation:   ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GestionProjets implements OnInit, OnDestroy {
  previewUrl: string | null = null;
previewOk    = false;
previewError = false;
  @Output() fermer = new EventEmitter<void>();

  private destroy$ = new Subject<void>();
  private readonly isStaff = inject(AdminAccess).isStaff();
  /** Le back refuse encore l'administrateur sur /api/moderateur/* (voir docs/backend-todo.md). */
  serverRestricted = false;
  loadError = false;

  projects: Project[] = [];
  isLoading  = true;

  // Form
  showForm    = false;
  editingId: number | null = null;
  saving      = false;
  form: FormGroup;

  // Delete confirm
  deleteTarget: Project | null = null;
  deleting = false;

  techInput = '';

  constructor(
    private svc: ModeratorService,
    private toast: ToastService,
    private fb:  FormBuilder,
    private cdr: ChangeDetectorRef,
  ) {
    this.form = this.fb.group({
      title:        ['', [Validators.required, Validators.maxLength(200)]],
      description:  ['', [Validators.required]],
      startDate:    ['', Validators.required],
      endDate:      [''],
      featured:     [false],
      imageUrl:     [''],
      technologies: [''],
      projectUrl:   [''],
    });
  }

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  load(): void {
    this.isLoading = true;
    this.loadError = false;
    this.svc.getAllProjects().pipe(takeUntil(this.destroy$)).subscribe({
      next: (data) => { this.projects = data; this.isLoading = false; this.cdr.markForCheck(); },
      error: () => { this.isLoading = false; this.loadError = true; this.cdr.markForCheck(); },
    });
  }

  openCreate(): void {
    this.editingId = null;
    this.form.reset({ featured: false });
    this.showForm = true;
    this.cdr.markForCheck();
  }

  openEdit(p: Project): void {
    this.editingId = p.id;
    this.form.patchValue({
      title: p.title, description: p.description,
      startDate: p.startDate, endDate: p.endDate ?? '',
      featured: p.featured, imageUrl: p.imageUrl ?? '',
      technologies: p.technologies ?? '', projectUrl: p.projectUrl ?? '',
    });
    this.showForm = true;
    this.cdr.markForCheck();
  }

  closeForm(): void { this.showForm = false; this.editingId = null; this.cdr.markForCheck(); }

  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const dto: ProjectDto = { ...this.form.value };

    const req$ = this.editingId
      ? this.svc.updateProject(this.editingId, dto)
      : this.svc.createProject(dto);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (p) => {
        if (this.editingId) {
          this.projects = this.projects.map(x => x.id === this.editingId ? p : x);
        } else {
          this.projects = [p, ...this.projects];
        }
        this.saving = false;
        this.showForm = false;
        this.flash('success', this.editingId ? 'Projet mis à jour.' : 'Projet créé avec succès.');
        this.editingId = null;
        this.cdr.markForCheck();
      },
      error: (err) => { this.saving = false; this.reportError(err, 'L’enregistrement a échoué.'); this.cdr.markForCheck(); },
    });
  }

  askDelete(p: Project): void { this.deleteTarget = p; this.cdr.markForCheck(); }
  cancelDelete(): void { this.deleteTarget = null; this.cdr.markForCheck(); }

  confirmDelete(): void {
    if (!this.deleteTarget) return;
    this.deleting = true;
    this.svc.deleteProject(this.deleteTarget.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.projects = this.projects.filter(p => p.id !== this.deleteTarget!.id);
        this.deleteTarget = null;
        this.deleting = false;
        this.flash('success', 'Projet supprimé.');
        this.cdr.markForCheck();
      },
      error: (err) => { this.deleting = false; this.cancelDelete(); this.reportError(err, 'La suppression a échoué.'); this.cdr.markForCheck(); },
    });
  }

  isInvalid(f: string): boolean {
    const c = this.form.get(f)!;
    return c.invalid && (c.dirty || c.touched);
  }

  private reportError(err: unknown, fallback: string): void {
    if ((err as { status?: number })?.status === 403 && this.isStaff) {
      this.serverRestricted = true;
      this.toast.error('Action temporairement réservée aux chercheurs : correction en cours côté serveur.');
    } else {
      this.toast.error(httpErrorMessage(err, fallback));
    }
    this.cdr.markForCheck();
  }

  private flash(type: 'success' | 'error', msg: string): void {
    if (type === 'success') this.toast.success(msg); else this.toast.error(msg);
  }
  
}