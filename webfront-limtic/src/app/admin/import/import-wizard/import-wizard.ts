import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, Subscription, catchError, map, of, switchMap, timer } from 'rxjs';

import { ImportTask, ImportType, ImportVerification } from '../../../models/import.model';
import { ImportService } from '../../../services/import.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService } from '../../../shared/toast/toast.service';
import { AdminAccess } from '../../core/admin-access.service';
import { IMPORT_TYPES, TARGETS, isTarget } from '../../core/entity-fields';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { ColumnMappingStep } from '../column-mapping-step/column-mapping-step';
import { FileChoice, ImportFileStep } from '../import-file-step/import-file-step';
import { buildTable, guessTarget, rememberMapping, toRequest } from '../import-mapping';
import { ImportResultStep } from '../import-result-step/import-result-step';
import { ImportTable } from '../import-state';
import { ImportStepper } from '../import-stepper/import-stepper';
import { ImportValidationStep, ServerCheck } from '../import-validation-step/import-validation-step';
import { validateRequest } from '../import-validate';

const TIME = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit' });

/**
 * Assistant d'import (`/admin/import?type=doctorants`) : Fichier → Colonnes → Vérification → Import.
 * Ouvert depuis le bouton « Importer » d'un tableau, il revient à ce tableau (`retour`).
 */
@Component({
  selector: 'app-import-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ImportStepper, ImportFileStep, ColumnMappingStep, ImportValidationStep, ImportResultStep, SidePanel, Icon, RouterLink],
  templateUrl: './import-wizard.html',
  styleUrl: './import-wizard.css',
})
export class ImportWizard {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(ImportService);
  private readonly toast = inject(ToastService);
  private readonly access = inject(AdminAccess);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly steps = ['Fichier', 'Colonnes', 'Vérification', 'Import'];
  protected readonly step = signal(0);
  protected readonly type = signal<ImportType | null>(null);
  protected readonly preset: boolean;
  protected readonly returnTo: string | null;

  protected readonly choice = signal<FileChoice | null>(null);
  protected readonly tables = signal<ImportTable[]>([]);
  protected readonly updateExisting = signal(false);
  protected readonly verification = signal<ImportVerification | null>(null);
  protected readonly server = signal<ServerCheck>('checking');
  protected readonly checkedAt = signal('');
  protected readonly task = signal<ImportTask | null>(null);
  protected readonly cancelled = signal(false);
  protected readonly cancelling = signal(false);
  protected readonly helpOpen = signal(false);

  private readonly verify$ = new Subject<number>();
  private run: Subscription | null = null;
  private built: { choice: FileChoice; type: ImportType } | null = null;

  protected readonly staff = this.access.isStaff;
  protected readonly allowed = computed<ImportType[]>(() => (this.staff() ? IMPORT_TYPES.map(t => t.key) : ['publications']));
  protected readonly isReport = computed(() => this.type() === 'rapport');
  protected readonly statusLabel = computed(() => (this.staff() ? 'Validé' : 'Brouillon'));
  protected readonly backLabel = computed(() => {
    const target = Object.values(TARGETS).find(t => t.route === this.returnTo);
    return target ? `Retour à la liste des ${target.label.toLowerCase()}` : 'Retour au tableau de bord';
  });

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const t = params.get('type');
    const known = this.allowed().includes(t as ImportType) ? (t as ImportType) : null;
    this.preset = !!known;
    this.type.set(known);
    const retour = params.get('retour');
    this.returnTo = retour && /^\/admin\/[a-z-]+$/.test(retour) ? retour : null;

    this.verify$.pipe(
      switchMap(wait => timer(wait).pipe(
        switchMap(() => this.service.verify(this.type()!, this.request()).pipe(map(v => ({ v })), catchError(() => of(null)))),
      )),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(res => {
      if (!res) { this.server.set('error'); return; }
      this.verification.set(res.v);
      this.checkedAt.set(TIME.format(new Date()).replace(':', 'h'));
      this.server.set('ok');
    });
    inject(DestroyRef).onDestroy(() => this.run?.unsubscribe());
  }

  private request(ignoreErrors = false) {
    const req = toRequest(this.choice()?.file.name ?? '', this.tables(), this.updateExisting());
    const v = this.verification();
    if (ignoreErrors && v) {
      const seen = new Set<string>();
      req.lignesIgnorees = v.problemes
        .filter(i => i.niveau === 'ERREUR' && !seen.has(`${i.type}:${i.ligne}`) && seen.add(`${i.type}:${i.ligne}`))
        .map(i => ({ type: i.type, ligne: i.ligne }));
    }
    return req;
  }

  protected setType(t: ImportType): void {
    this.type.set(t);
    this.router.navigate([], { relativeTo: this.route, queryParams: { type: t }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  // ── Étape 1 → 2 ──────────────────────────────────────────────────
  protected onFile(choice: FileChoice): void {
    const type = this.type();
    if (!type) return;
    const b = this.built;
    const same = b && b.type === type && b.choice.file === choice.file && b.choice.sheet === choice.sheet && b.choice.headerRow === choice.headerRow;
    if (!same) {
      const f = choice.file;
      this.tables.set(type === 'rapport'
        ? f.sheets.filter(s => s.rows.length > 1).map(s => buildTable(s, guessTarget(s.name), s.name))
        : [buildTable(f.sheets.find(s => s.name === choice.sheet) ?? f.sheets[0], isTarget(type) ? type : null, f.format === 'xlsx' ? choice.sheet : null, choice.headerRow)]);
      this.built = { choice, type };
    }
    this.choice.set(choice);
    this.goTo(1);
  }

  // ── Étape 2 → 3 ──────────────────────────────────────────────────
  protected onMapped(): void {
    for (const t of this.tables()) rememberMapping(t);
    this.goTo(2);
    this.checkNow(0);
  }

  /** Contrôle immédiat dans le navigateur, puis validation par le serveur (qui fait foi). */
  protected checkNow(wait: number): void {
    this.verification.set(validateRequest(this.request()));
    this.server.set('checking');
    this.verify$.next(wait);
  }

  // ── Étape 3 → 4 ──────────────────────────────────────────────────
  protected startImport(): void {
    const type = this.type();
    if (!type) return;
    const req = this.request(true);
    this.goTo(3);
    this.task.set(null);
    this.cancelled.set(false);
    this.run?.unsubscribe();
    this.run = this.service.start(type, req).pipe(
      switchMap(({ tacheId }) => this.service.watch(tacheId)),
      catchError(() => of<ImportTask>({ id: '', statut: 'ECHEC', progression: 0, traitees: 0, total: 0, compteRendu: null,
        message: 'Le serveur n’a pas pu lancer l’import. Aucune fiche n’a été enregistrée.' })),
    ).subscribe(t => this.task.set(t));
  }

  protected viewImported(): void {
    const s = this.task()?.compteRendu;
    const target = this.tables().find(t => t.target)?.target;
    if (!s || !target) return;
    this.router.navigate([TARGETS[target].route], { queryParams: { import: s.importId } });
  }

  protected cancelImport(): void {
    const s = this.task()?.compteRendu;
    if (!s) return;
    this.cancelling.set(true);
    this.service.cancel(s.importId).subscribe({
      next: () => {
        this.cancelling.set(false);
        this.cancelled.set(true);
        this.toast.success(`Import annulé : ${s.creees} fiche${s.creees > 1 ? 's' : ''} supprimée${s.creees > 1 ? 's' : ''}.`);
      },
      error: () => {
        this.cancelling.set(false);
        this.toast.error('L’import n’a pas pu être annulé. Réessayez, ou supprimez les fiches depuis le tableau.');
      },
    });
  }

  protected newImport(): void {
    this.run?.unsubscribe();
    this.choice.set(null);
    this.tables.set([]);
    this.built = null;
    this.verification.set(null);
    this.task.set(null);
    this.cancelled.set(false);
    this.updateExisting.set(false);
    this.goTo(0);
  }

  protected redeposit(): void {
    this.choice.set(null);
    this.built = null;
    this.goTo(0);
  }

  protected leave(): void {
    this.router.navigateByUrl(this.returnTo ?? '/admin');
  }

  protected go(i: number): void {
    if (i < this.step() && this.step() < 3) this.goTo(i);
  }

  protected goTo(i: number): void {
    this.step.set(i);
    afterNextRender(() => {
      this.host.nativeElement.querySelector<HTMLElement>('.wizard__step h2[tabindex="-1"]')?.focus();
      this.host.nativeElement.scrollIntoView({ block: 'start' });
    }, { injector: this.injector });
  }
}
