import {
  Component, OnDestroy,
  ViewEncapsulation, ChangeDetectionStrategy, ChangeDetectorRef,
  Output, EventEmitter,
} from '@angular/core';
import { CommonModule }      from '@angular/common';
import {
  ReactiveFormsModule, FormBuilder, FormGroup,
  Validators, AbstractControl, FormsModule,
} from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { PublicationResponse } from '../models/publication.model';
import { PublicationService }  from '../services/publication-service';


@Component({
  selector: 'app-soumettre-publication',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './soumettre-publication.html',
  styleUrl:    './soumettre-publication.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SoumettrePublication implements OnDestroy {

  @Output() fermer = new EventEmitter<void>();
  @Output() soumis = new EventEmitter<PublicationResponse>();

  private destroy$ = new Subject<void>();

  form: FormGroup;
  fichierPdf : File | null = null;
  nomFichier  = '';
  motsCles   : string[] = [];
  motCleInput = '';

  loading   = false;
  success   = false;
  errorMsg  : string | null = null;

  // ── IA state ─────────────────────────────────────────────────
  analysing       = false;   // appel IA en cours
  analyseStep     = 0;       // étape affichée dans le stepper
  analyseStepsDone: boolean[] = [false, false, false]; // lecture, résumé, mots-clés

  readonly anneeMin = 1900;
  readonly anneeMax = new Date().getFullYear();

  // Messages affichés pendant l'analyse (comme les grands sites)
  readonly IA_STEPS = [
    { icon: '📖', label: 'Lecture du document PDF…'         },
    { icon: '✍️', label: 'Génération du résumé…'            },
    { icon: '🏷️', label: 'Extraction des mots-clés…'        },
  ];

  constructor(
    private fb  : FormBuilder,
    private svc : PublicationService,
   
    private cdr : ChangeDetectorRef,
  ) {
    this.form = this.fb.group({
      titre           : ['', [Validators.required, Validators.maxLength(255)]],
      resume          : ['', [Validators.maxLength(2000)]],
      doi             : ['', [Validators.maxLength(255)]],
      anneePublication: [
        new Date().getFullYear(),
        [Validators.required, Validators.min(1900), Validators.max(2100)],
      ],
    });
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  // ── Mots-clés ────────────────────────────────────────────────
  ajouterMotCle(): void {
    const mc = this.motCleInput.trim();
    if (mc && !this.motsCles.includes(mc) && this.motsCles.length < 10) {
      this.motsCles    = [...this.motsCles, mc];
      this.motCleInput = '';
      this.cdr.markForCheck();
    }
  }
  onMotCleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); this.ajouterMotCle(); }
  }
  supprimerMotCle(mc: string): void {
    this.motsCles = this.motsCles.filter(m => m !== mc);
    this.cdr.markForCheck();
  }

  // ── Fichier PDF → appel IA ───────────────────────────────────
  onFichierChange(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!file) return;

    if (file.type !== 'application/pdf') {
      this.errorMsg = 'Seuls les fichiers PDF sont acceptés.';
      this.cdr.markForCheck(); return;
    }
    if (file.size > 20 * 1024 * 1024) {
      this.errorMsg = 'Le fichier ne doit pas dépasser 20 Mo.';
      this.cdr.markForCheck(); return;
    }

    this.fichierPdf  = file;
    this.nomFichier  = file.name;
    this.errorMsg    = null;
    this.cdr.markForCheck();

    // Lancer l'analyse IA
    this.lancerAnalyseIA(file);
  }

  supprimerFichier(): void {
    if (this.analysing) return;
    this.fichierPdf       = null;
    this.nomFichier       = '';
    this.analyseStepsDone = [false, false, false];
    this.analyseStep      = 0;
    this.cdr.markForCheck();
  }

  // ── Analyse IA avec stepper animé ───────────────────────────
  private lancerAnalyseIA(file: File): void {
    this.analysing        = true;
    this.analyseStep      = 0;
    this.analyseStepsDone = [false, false, false];
    this.cdr.markForCheck();

    // Étape 1 : lecture (simulée 600ms puis on lance l'appel réel)
    setTimeout(() => {
      this.analyseStepsDone[0] = true;
      this.analyseStep         = 1;
      this.cdr.markForCheck();

      // Appel réel → /api/ia/resumer-pdf
      this.svc.resumerPdf(file)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            // Étape 2 : résumé prêt
            this.analyseStepsDone[1] = true;
            this.analyseStep         = 2;
            this.form.patchValue({ resume: res.resume });
            this.cdr.markForCheck();

            // Appel 2 → /api/ia/mots-cles depuis le résumé
            this.svc.extraireMotsCles(res.resume)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (mots) => {
                  this.analyseStepsDone[2] = true;
                  this.analyseStep         = 3;
                  // Fusionner sans doublons, max 10
                  const merged = [...new Set([...this.motsCles, ...mots])].slice(0, 10);
                  this.motsCles  = merged;
                  this.analysing = false;
                  this.cdr.markForCheck();
                },
                error: () => {
                  // Mots-clés échoués : on continue quand même
                  this.analyseStepsDone[2] = true;
                  this.analyseStep         = 3;
                  this.analysing           = false;
                  this.cdr.markForCheck();
                }
              });
          },
          error: (err) => {
            this.analysing = false;
            this.errorMsg  = 'L\'analyse IA a échoué. Remplissez manuellement.';
            this.cdr.markForCheck();
          }
        });
    }, 600);
  }

  // ── Soumission ───────────────────────────────────────────────
  onSubmit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (this.analysing)    { return; } // attendre la fin de l'IA

    this.loading  = true;
    this.errorMsg = null;

    this.svc
      .soumettre(
        { ...this.form.value, motsCles: this.motsCles },
        this.fichierPdf ?? undefined,
      )
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (pub) => {
          this.loading = false;
          this.success = true;
          this.cdr.markForCheck();
          setTimeout(() => { this.soumis.emit(pub); this.fermer.emit(); }, 1800);
        },
        error: (err) => {
          this.loading  = false;
          this.errorMsg = this.parseErr(err);
          this.cdr.markForCheck();
        },
      });
  }

  onFermer(): void { this.fermer.emit(); }

  // ── Helpers ──────────────────────────────────────────────────
  field(name: string): AbstractControl { return this.form.get(name)!; }

  isInvalid(name: string): boolean {
    const c = this.field(name);
    return c.invalid && (c.dirty || c.touched);
  }

  fieldError(name: string): string {
    const c = this.field(name);
    if (c.hasError('required'))  return 'Ce champ est obligatoire.';
    if (c.hasError('maxlength')) return `Maximum ${c.errors?.['maxlength'].requiredLength} caractères.`;
    if (c.hasError('min'))       return `Année minimale : ${this.anneeMin}.`;
    if (c.hasError('max'))       return `Année maximale : ${this.anneeMax}.`;
    return '';
  }

  get charCount(): number { return this.field('resume').value?.length ?? 0; }

  private parseErr(err: any): string {
    if (err?.error?.message) return err.error.message;
    if (err?.status === 401)  return 'Session expirée. Veuillez vous reconnecter.';
    if (err?.status === 413)  return 'Le fichier est trop volumineux.';
    if (err?.status === 0)    return 'Impossible de contacter le serveur.';
    return 'Une erreur est survenue. Veuillez réessayer.';
  }
}