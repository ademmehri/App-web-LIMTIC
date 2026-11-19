import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, computed, inject, linkedSignal, signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, forkJoin, map, of } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { Icon } from '../../shared/icon/icon';
import { StudentService } from '../../services/student.service';
import { ResearcherService } from '../../services/researcher.service';
import { ResearchAxis, ResearcherSummary } from '../../models/researcher.model';
import { AdminStudent, DefenseInput, Student, StudentInput, StudentType } from '../../models/student.model';
import { MenuOption } from '../filter-menu/filter-menu';
import { StatTile, StudentsStats } from '../students-stats/students-stats';
import { StudentsFilters } from '../students-filters/students-filters';
import { StudentCard } from '../student-card/student-card';
import { RowAction, StudentsTable } from '../students-table/students-table';
import { StudentAction } from '../student-actions/student-actions';
import { DefenseDialog } from '../defense-dialog/defense-dialog';
import { ConfirmDialog } from '../confirm-dialog';
import { StudentFormDialog } from '../student-form-dialog/student-form-dialog';
import {
  StudentRow, VALIDATION_LABEL, WORDING, countLabel, personName, supervisorsOf, toRow, yearLabel,
} from '../student-labels';
import {
  DEFAULT_FILTERS, StudentFilterState, StudentSort, filterStudents, parseFilters, sortStudents, statusOptions,
  toQueryParams,
} from '../student-filter-state';
import { collator } from '../../researchers/researcher-labels';
import { ADMIN_SHELL } from '../../admin/core/admin-shell';

type Store = Record<StudentType, Student[]>;
type Dialog =
  | { kind: 'form'; row: StudentRow | null }
  | { kind: 'defend'; row: StudentRow }
  | { kind: 'archive'; row: StudentRow };

interface ActiveTag {
  id: string;
  label: string;
  remove: Partial<StudentFilterState>;
}

const PAGE_SIZE = 24;
const MAX_PROMOTION_CHIPS = 4;

/**
 * Annuaire des doctorants et mastériens.
 * Public (/laboratoire/doctorants) ou administration (/admin/doctorants,
 * `data: { mode: 'admin' }`) : mêmes composants, actions en plus.
 */
@Component({
  selector: 'app-students-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Navbar, FooterComponent, Icon, StudentsStats, StudentsFilters, StudentCard, StudentsTable,
    DefenseDialog, ConfirmDialog, StudentFormDialog,
  ],
  templateUrl: './students-page.html',
  // Barre de résultats, étiquettes et états vides communs avec l'annuaire des chercheurs
  styleUrls: [
    '../../researchers/researchers-page/researchers-page.css',
    '../../researchers/researchers-page/researchers-page-states.css',
    '../student-buttons.css',
    './students-page.css',
  ],
  host: { '[class.is-admin]': 'mode === "admin"' },
})
export class StudentsPage {
  protected readonly inShell = inject(ADMIN_SHELL, { optional: true }) ?? false;
  private readonly service = inject(StudentService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly importInput = viewChild<ElementRef<HTMLInputElement>>('importInput');

  protected readonly mode: 'public' | 'admin' = this.route.snapshot.data['mode'] === 'admin' ? 'admin' : 'public';
  protected readonly year = new Date().getFullYear();
  protected readonly skeletons = [0, 1, 2, 3, 4, 5, 6, 7];

  // ── Données ────────────────────────────────────────────────────────
  protected readonly status = signal<'loading' | 'ok' | 'error'>('loading');
  private readonly store = signal<Store | null>(null);

  protected readonly filters = toSignal(this.route.queryParamMap.pipe(map(parseFilters)), {
    initialValue: parseFilters(this.route.snapshot.queryParamMap),
  });
  protected readonly wording = computed(() => WORDING[this.filters().type]);

  private readonly all = computed(() => this.store()?.[this.filters().type] ?? []);
  protected readonly results = computed(() => {
    const f = this.filters();
    return sortStudents(filterStudents(this.all(), f), f.tri);
  });
  /** Nombre de fiches affichées ; revient à une page à chaque changement de filtre. */
  protected readonly limit = linkedSignal({ source: this.filters, computation: () => PAGE_SIZE });
  protected readonly rows = computed(() => this.results().slice(0, this.limit()).map(toRow));
  protected readonly remaining = computed(() => this.results().length - this.rows().length);

  protected readonly counts = computed(() => {
    const s = this.store();
    const ongoing = (list: Student[] = []) => list.filter(x => x.statut === 'EN_COURS').length;
    const doneThisYear = (list: Student[] = []) =>
      list.filter(x => x.statut !== 'EN_COURS' && x.dateSoutenance?.startsWith(String(this.year))).length;
    return s && {
      doctorants: ongoing(s.doctorants),
      masteriens: ongoing(s.masteriens),
      theses: doneThisYear(s.doctorants),
      memoires: doneThisYear(s.masteriens),
    };
  });

  protected readonly typeOptions = computed(() => (['doctorants', 'masteriens'] as const).map(type => ({
    type, label: WORDING[type].title, count: this.counts()?.[type] ?? null,
  })));

  /** « 27 doctorants · 15 mastériens · 7 thèses soutenues en 2026 » (les zéros sont omis). */
  protected readonly summary = computed(() => {
    const c = this.counts();
    if (!c) return null;
    return [
      c.doctorants && countLabel(c.doctorants, 'doctorant', 'doctorants'),
      c.masteriens && countLabel(c.masteriens, 'mastérien', 'mastériens'),
      c.theses && `${countLabel(c.theses, 'thèse soutenue', 'thèses soutenues')} en ${this.year}`,
    ].filter(Boolean).join(' · ');
  });

  protected readonly tiles = computed<StatTile[]>(() => {
    const c = this.counts();
    const f = this.filters();
    const ongoing = (type: StudentType) =>
      f.type === type && f.statut === 'en-cours' && !f.niveau && !f.promotion && !f.soutenance;
    const doneThisYear = (type: StudentType) => f.type === type && f.statut === 'termines' && f.soutenance === this.year;
    return [
      { id: 'doctorants', label: 'Doctorants en cours', value: c?.doctorants ?? null, icon: 'cap',
        filters: { type: 'doctorants', statut: 'en-cours' }, active: ongoing('doctorants') },
      { id: 'theses', label: `Thèses soutenues en ${this.year}`, value: c?.theses ?? null, icon: 'award',
        filters: { type: 'doctorants', statut: 'termines', soutenance: this.year }, active: doneThisYear('doctorants') },
      { id: 'masteriens', label: 'Mastériens en cours', value: c?.masteriens ?? null, icon: 'users',
        filters: { type: 'masteriens', statut: 'en-cours' }, active: ongoing('masteriens') },
      { id: 'memoires', label: `Mémoires soutenus en ${this.year}`, value: c?.memoires ?? null, icon: 'file',
        filters: { type: 'masteriens', statut: 'termines', soutenance: this.year }, active: doneThisYear('masteriens') },
    ];
  });

  // ── Options des filtres (effectifs compatibles avec les autres filtres) ──
  protected readonly supervisorOptions = computed<MenuOption[]>(() => {
    const names = new Map<string, { nom: string; label: string }>();
    for (const s of this.all()) {
      for (const p of supervisorsOf(s)) if (p.slug) names.set(p.slug, { nom: p.nom, label: personName(p) });
    }
    const pool = filterStudents(this.all(), this.filters(), 'encadrant');
    return [...names.entries()]
      .sort((a, b) => collator.compare(a[1].nom, b[1].nom))
      .map(([slug, p]) => ({
        value: slug, label: p.label, count: pool.filter(s => supervisorsOf(s).some(x => x.slug === slug)).length,
      }));
  });

  protected readonly axisOptions = computed<MenuOption[]>(() => {
    const names = new Map<string, string>();
    for (const s of this.all()) if (s.axe) names.set(s.axe.slug, s.axe.nom);
    const pool = filterStudents(this.all(), this.filters(), 'axe');
    return [...names.entries()]
      .sort((a, b) => collator.compare(a[1], b[1]))
      .map(([slug, nom]) => ({ value: slug, label: nom, count: pool.filter(s => s.axe?.slug === slug).length }));
  });

  protected readonly promotions = computed(() => {
    const list = this.store()?.masteriens ?? [];
    const set = new Set(list.map(s => ('promotion' in s ? s.promotion : '')).filter(Boolean));
    return [...set].sort().reverse().slice(0, MAX_PROMOTION_CHIPS);
  });

  protected readonly resultLabel = computed(() => {
    const w = this.wording();
    return countLabel(this.results().length, w.one, w.many);
  });

  protected readonly tags = computed<ActiveTag[]>(() => {
    const f = this.filters();
    const w = this.wording();
    const tags: ActiveTag[] = [];
    const label = (opts: MenuOption[], v: string) => opts.find(o => o.value === v)?.label ?? v;
    if (f.q.trim()) tags.push({ id: 'q', label: `« ${f.q.trim()} »`, remove: { q: '' } });
    if (f.niveau) tags.push({ id: 'niveau', label: f.niveau === '4' ? '4e année et +' : yearLabel(Number(f.niveau)), remove: { niveau: '' } });
    if (f.promotion) tags.push({ id: 'promotion', label: `Promotion ${f.promotion}`, remove: { promotion: '', statut: 'en-cours' } });
    if (f.encadrant) tags.push({ id: 'encadrant', label: `${w.supervisor} : ${label(this.supervisorOptions(), f.encadrant)}`, remove: { encadrant: '' } });
    if (f.axe) tags.push({ id: 'axe', label: label(this.axisOptions(), f.axe), remove: { axe: '' } });
    if (f.soutenance) {
      tags.push({ id: 'soutenance', label: `${f.type === 'doctorants' ? 'Soutenues' : 'Diplômés'} en ${f.soutenance}`, remove: { soutenance: null } });
    } else if (f.statut !== 'en-cours' && !f.promotion) {
      tags.push({ id: 'statut', label: `Statut : ${statusOptions(f.type).find(o => o.value === f.statut)!.label}`, remove: { statut: 'en-cours' } });
    }
    if (f.validation) tags.push({ id: 'validation', label: VALIDATION_LABEL[f.validation], remove: { validation: '' } });
    return tags;
  });

  // ── Administration ─────────────────────────────────────────────────
  protected readonly dialog = signal<Dialog | null>(null);
  protected readonly busy = signal(false);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly notice = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);

  protected readonly researchers = this.mode === 'admin'
    ? toSignal(inject(ResearcherService).list().pipe(catchError(() => of([] as ResearcherSummary[]))), { initialValue: [] })
    : signal<ResearcherSummary[]>([]);
  protected readonly axes = computed<ResearchAxis[]>(() => {
    const map = new Map<string, ResearchAxis>();
    for (const r of this.researchers()) for (const a of r.axes) map.set(a.slug, a);
    return [...map.values()].sort((a, b) => collator.compare(a.nom, b.nom));
  });

  constructor() {
    const defaultType = this.route.snapshot.data['type'];
    if (defaultType === 'masteriens' && !this.route.snapshot.queryParamMap.has('type')) {
      this.router.navigate([], { relativeTo: this.route, queryParams: { type: defaultType }, replaceUrl: true });
    }
    inject(Title).setTitle(this.mode === 'admin' ? 'Doctorants et mastériens — Administration LIMTIC' : 'Doctorants et mastériens — LIMTIC');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Doctorants et mastériens du LIMTIC (ISI, Université de Tunis El Manar) : sujets de thèse et de mémoire, '
        + 'encadrants, axes de recherche et soutenances.',
    });
    this.load();
  }

  private fetch(type: StudentType): Observable<Student[]> {
    return this.mode === 'admin' ? this.service.adminList(type) : this.service.list(type);
  }

  private load(): void {
    this.status.set('loading');
    forkJoin({ doctorants: this.fetch('doctorants'), masteriens: this.fetch('masteriens') })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: store => {
          this.store.set(store);
          this.status.set('ok');
        },
        error: () => this.status.set('error'),
      });
  }

  protected retry(): void {
    this.load();
  }

  // ── Filtres ────────────────────────────────────────────────────────
  protected update(change: Partial<StudentFilterState>): void {
    const current = this.filters();
    const next = { ...current, ...change };
    const onlyText = Object.keys(change).length === 1 && 'q' in change;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toQueryParams(next),
      // la frappe remplace l'entrée d'historique ; les autres filtres en créent une
      replaceUrl: onlyText && !!current.q && !!next.q,
    });
  }

  /** Change de liste ou applique un indicateur : repart des filtres par défaut. */
  protected switchTo(change: Partial<StudentFilterState>): void {
    const { vue, tri } = this.filters();
    this.update({ ...DEFAULT_FILTERS, vue, tri, ...change });
  }

  protected resetFilters(): void {
    this.switchTo({ type: this.filters().type });
  }

  protected setSort(tri: StudentSort): void {
    this.update({ tri });
  }

  protected showMore(): void {
    this.limit.update(n => n + PAGE_SIZE);
  }

  // ── Actions d'administration ───────────────────────────────────────
  protected onAction(row: StudentRow, action: StudentAction): void {
    this.dialogError.set(null);
    this.dialog.set(action === 'edit' ? { kind: 'form', row } : ({ kind: action, row } as Dialog));
  }

  protected onRowAction(e: RowAction): void {
    this.onAction(e.row, e.action);
  }

  protected openCreate(): void {
    this.dialogError.set(null);
    this.dialog.set({ kind: 'form', row: null });
  }

  protected closeDialog(): void {
    if (!this.busy()) this.dialog.set(null);
  }

  protected adminStudent(row: StudentRow | null): AdminStudent | null {
    return row ? (row.student as AdminStudent) : null;
  }

  protected saveStudent(input: StudentInput): void {
    const d = this.dialog();
    if (d?.kind !== 'form') return;
    const type = this.filters().type;
    const request = d.row ? this.service.update(type, d.row.student.id, input) : this.service.create(type, input);
    this.run(request, saved => {
      this.replace(type, saved, !d.row);
      return d.row ? 'Fiche enregistrée.' : `Fiche de ${personName(saved)} ajoutée.`;
    });
  }

  protected confirmDefense(input: DefenseInput): void {
    const d = this.dialog();
    if (d?.kind !== 'defend') return;
    const type = d.row.type;
    this.run(this.service.defend(type, d.row.student.id, input), saved => {
      this.replace(type, saved, false);
      return `${personName(saved)} : soutenance enregistrée et ajoutée au rapport d’activité.`;
    });
  }

  protected confirmArchive(): void {
    const d = this.dialog();
    if (d?.kind !== 'archive') return;
    const { type, student } = d.row;
    this.run(this.service.archive(type, student.id), () => {
      this.store.update(s => s && { ...s, [type]: s[type].filter(x => x.id !== student.id) });
      return `Fiche de ${d.row.name} archivée.`;
    });
  }

  private run<T>(request: Observable<T>, done: (value: T) => string): void {
    this.busy.set(true);
    this.dialogError.set(null);
    request.pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        this.notice.set({ kind: 'ok', text: done(value) });
        this.dialog.set(null);
      },
      error: () => this.dialogError.set('L’enregistrement a échoué. Réessayez ; si le problème persiste, contactez l’administrateur.'),
    });
  }

  private replace(type: StudentType, saved: Student, isNew: boolean): void {
    this.store.update(s => s && {
      ...s,
      [type]: isNew ? [saved, ...s[type]] : s[type].map(x => (x.id === saved.id ? saved : x)),
    });
  }

  protected exportCsv(): void {
    const type = this.filters().type;
    this.service.export(type).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => this.download(blob, `${type}-${new Date().toISOString().slice(0, 10)}.csv`),
      error: () => this.notice.set({ kind: 'error', text: 'L’export n’a pas pu être généré.' }),
    });
  }

  protected chooseImport(): void {
    this.importInput()?.nativeElement.click();
  }

  protected importCsv(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.service.import(this.filters().type, file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: report => {
        const errors = report.erreurs.length
          ? ` ${countLabel(report.erreurs.length, 'ligne refusée', 'lignes refusées')} (ligne ${report.erreurs[0].ligne} : ${report.erreurs[0].message})`
          : '';
        this.notice.set({
          kind: report.erreurs.length ? 'error' : 'ok',
          text: `${countLabel(report.importes, 'fiche importée', 'fiches importées')}.${errors}`,
        });
        if (report.importes) this.load();
      },
      error: () => this.notice.set({ kind: 'error', text: 'Le fichier n’a pas pu être importé. Vérifiez son format (CSV UTF-8, séparateur « ; »).' }),
    });
  }

  private download(blob: Blob, filename: string): void {
    if (!this.isBrowser) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }
}
