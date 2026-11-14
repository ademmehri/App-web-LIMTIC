import {
  Component, OnInit, OnDestroy,
  ViewEncapsulation, ChangeDetectionStrategy, ChangeDetectorRef,
  Output, EventEmitter,
} from '@angular/core';
import { CommonModule }       from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { News, NewsDto, NewsType } from '../models/moderator.model';
import { ModeratorService } from '../services/moderator';


@Component({
  selector: 'app-gestion-news',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './gestion-news.html',
  styleUrls: ['./gestion-news.css'],
  encapsulation:   ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GestionNews implements OnInit, OnDestroy {
  @Output() fermer = new EventEmitter<void>();

  private destroy$ = new Subject<void>();

  newsList: News[] = [];
  filtered: News[] = [];
  isLoading  = true;
  errorMsg: string | null = null;
  successMsg: string | null = null;

  // Filters
  filterType: 'ALL' | NewsType = 'ALL';
  filterPublished: 'ALL' | 'true' | 'false' = 'ALL';

  // Form
  showForm   = false;
  editingId: number | null = null;
  saving     = false;
  form: FormGroup;

  // Delete
  deleteTarget: News | null = null;
  deleting = false;

  readonly newsTypes: { label: string; value: NewsType }[] = [
    { label: 'Actualité',    value: 'ACTUALITY' },
    { label: 'Annonce',      value: 'ANNOUNCEMENT' },
  ];

  constructor(
    private svc: ModeratorService,
    private fb:  FormBuilder,
    private cdr: ChangeDetectorRef,
  ) {
    this.form = this.fb.group({
      title:     ['', [Validators.required, Validators.maxLength(255)]],
      content:   ['', Validators.required],
      type:      ['ACTUALITY', Validators.required],
      published: [false],
    });
  }

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  load(): void {
    this.isLoading = true;
    this.svc.getAllNews().pipe(takeUntil(this.destroy$)).subscribe({
      next: (data) => {
        this.newsList = data;
        this.applyFilters();
        this.isLoading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.isLoading = false; this.errorMsg = 'Erreur de chargement.'; this.cdr.markForCheck(); },
    });
  }

  applyFilters(): void {
    let res = [...this.newsList];
    if (this.filterType !== 'ALL')       res = res.filter(n => n.type === this.filterType);
    if (this.filterPublished !== 'ALL')  res = res.filter(n => String(n.published) === this.filterPublished);
    this.filtered = res;
    this.cdr.markForCheck();
  }

  openCreate(): void {
    this.editingId = null;
    this.form.reset({ type: 'ACTUALITY', published: false });
    this.showForm = true;
    this.cdr.markForCheck();
  }

  openEdit(n: News): void {
    this.editingId = n.id;
    this.form.patchValue({ title: n.title, content: n.content, type: n.type, published: n.published });
    this.showForm = true;
    this.cdr.markForCheck();
  }

  closeForm(): void { this.showForm = false; this.editingId = null; this.cdr.markForCheck(); }

  submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const dto: NewsDto = this.form.value;

    const req$ = this.editingId
      ? this.svc.updateNews(this.editingId, dto)
      : this.svc.createNews(dto);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (n) => {
        if (this.editingId) {
          this.newsList = this.newsList.map(x => x.id === this.editingId ? n : x);
        } else {
          this.newsList = [n, ...this.newsList];
        }
        this.saving = false;
        this.showForm = false;
        this.applyFilters();
        this.flash('success', this.editingId ? 'Actualité mise à jour.' : 'Actualité créée.');
        this.editingId = null;
        this.cdr.markForCheck();
      },
      error: () => { this.saving = false; this.flash('error', 'Erreur lors de la sauvegarde.'); this.cdr.markForCheck(); },
    });
  }

  askDelete(n: News): void { this.deleteTarget = n; this.cdr.markForCheck(); }
  cancelDelete(): void { this.deleteTarget = null; this.cdr.markForCheck(); }

  confirmDelete(): void {
    if (!this.deleteTarget) return;
    this.deleting = true;
    this.svc.deleteNews(this.deleteTarget.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.newsList = this.newsList.filter(n => n.id !== this.deleteTarget!.id);
        this.deleteTarget = null;
        this.deleting = false;
        this.applyFilters();
        this.flash('success', 'Actualité supprimée.');
        this.cdr.markForCheck();
      },
      error: () => { this.deleting = false; this.cancelDelete(); this.cdr.markForCheck(); },
    });
  }

  typeLabel(t: NewsType): string { return t === 'ACTUALITY' ? 'Actualité' : 'Annonce'; }
  isInvalid(f: string): boolean { const c = this.form.get(f)!; return c.invalid && (c.dirty || c.touched); }

  private flash(type: 'success' | 'error', msg: string): void {
    if (type === 'success') { this.successMsg = msg; setTimeout(() => { this.successMsg = null; this.cdr.markForCheck(); }, 3000); }
    else { this.errorMsg = msg; setTimeout(() => { this.errorMsg = null; this.cdr.markForCheck(); }, 4000); }
  }
}