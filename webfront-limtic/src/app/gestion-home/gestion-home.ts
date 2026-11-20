import {
  Component, OnInit, OnDestroy,
  ViewEncapsulation, ChangeDetectionStrategy, ChangeDetectorRef,
  Output, EventEmitter,
} from '@angular/core';
import { CommonModule }       from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { HomeContent, HomeContentDto } from '../models/moderator.model';
import { ModeratorService } from '../services/moderator';
import { ToastService, httpErrorMessage } from '../shared/toast/toast.service';
import { Icon } from '../shared/icon/icon';


@Component({
  selector: 'app-gestion-home',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, Icon],
  templateUrl: './gestion-home.html',
  styleUrls: [
    '../admin/ui/gestion-page.css', '../admin/ui/gestion-table.css',
    '../admin/ui/gestion-forms.css', '../admin/ui/gestion-dialogs.css',
  ],
  encapsulation:   ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GestionHome implements OnInit, OnDestroy {
  @Output() fermer = new EventEmitter<void>();

  private destroy$ = new Subject<void>();

  sections: HomeContent[] = [];
  isLoading  = true;
  loadError = false;

  // Form
  showForm   = false;
  editingId: number | null = null;
  saving     = false;
  form: FormGroup;

  // Delete
  deleteTarget: HomeContent | null = null;
  deleting = false;

  readonly sectionKeys = [
    'hero', 'about', 'research_areas', 'team', 'publications', 'contact', 'partners',
  ];

  constructor(
    private svc: ModeratorService,
    private toast: ToastService,
    private fb:  FormBuilder,
    private cdr: ChangeDetectorRef,
  ) {
    this.form = this.fb.group({
      sectionKey:   ['', Validators.required],
      sectionTitle: ['', [Validators.required, Validators.maxLength(150)]],
      content:      ['', Validators.required],
      displayOrder: [0, [Validators.required, Validators.min(0)]],
      active:       [true],
    });
  }

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  load(): void {
    this.isLoading = true;
    this.loadError = false;
    this.svc.getHomeContents().pipe(takeUntil(this.destroy$)).subscribe({
      next: (data) => {
        this.sections  = data.sort((a, b) => a.displayOrder - b.displayOrder);
        this.isLoading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.isLoading = false; this.loadError = true; this.cdr.markForCheck(); },
    });
  }

  openCreate(): void {
    this.editingId = null;
    this.form.reset({ displayOrder: this.sections.length, active: true });
    this.showForm = true;
    this.cdr.markForCheck();
  }

  openEdit(s: HomeContent): void {
    this.editingId = s.id;
    this.form.patchValue({
      sectionKey: s.sectionKey, sectionTitle: s.sectionTitle,
      content: s.content, displayOrder: s.displayOrder, active: s.active,
    });
    this.showForm = true;
    this.cdr.markForCheck();
  }

  closeForm(): void { this.showForm = false; this.editingId = null; this.cdr.markForCheck(); }

  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const dto: HomeContentDto = this.form.value;

    this.svc.saveHomeContent(dto).pipe(takeUntil(this.destroy$)).subscribe({
      next: (s) => {
        if (this.editingId) {
          this.sections = this.sections.map(x => x.id === this.editingId ? s : x);
        } else {
          this.sections = [...this.sections, s].sort((a, b) => a.displayOrder - b.displayOrder);
        }
        this.saving = false;
        this.showForm = false;
        this.flash('success', this.editingId ? 'Section mise à jour.' : 'Section créée.');
        this.editingId = null;
        this.cdr.markForCheck();
      },
      error: (err) => { this.saving = false; this.toast.error(httpErrorMessage(err, 'L’enregistrement a échoué.')); this.cdr.markForCheck(); },
    });
  }

  askDelete(s: HomeContent): void { this.deleteTarget = s; this.cdr.markForCheck(); }
  cancelDelete(): void { this.deleteTarget = null; this.cdr.markForCheck(); }

  confirmDelete(): void {
    if (!this.deleteTarget) return;
    this.deleting = true;
    this.svc.deleteHomeContent(this.deleteTarget.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.sections    = this.sections.filter(s => s.id !== this.deleteTarget!.id);
        this.deleteTarget = null;
        this.deleting     = false;
        this.flash('success', 'Section supprimée.');
        this.cdr.markForCheck();
      },
      error: (err) => { this.deleting = false; this.cancelDelete(); this.toast.error(httpErrorMessage(err, 'La suppression a échoué.')); this.cdr.markForCheck(); },
    });
  }

  isInvalid(f: string): boolean { const c = this.form.get(f)!; return c.invalid && (c.dirty || c.touched); }

  private flash(type: 'success' | 'error', msg: string): void {
    if (type === 'success') this.toast.success(msg); else this.toast.error(msg);
  }
}