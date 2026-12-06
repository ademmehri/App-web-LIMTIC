import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { AuthService } from '../../services/auth-service';
import { DomaineSimple, RecommandationService } from '../../services/recommandationservice';
import { GRADE_LABEL, RoleRequest, RoleRequestService } from '../../services/role-request.service';
import { httpErrorMessage } from '../../shared/toast/toast.service';

const WHEN = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const MAX_AXES = 5;

type Errors = Partial<Record<'grade' | 'telephone' | 'institution' | 'axes' | 'message', string>>;

/**
 * « Demande de rôle chercheur » (/demande-chercheur) : un compte Utilisateur qui fait partie du LIMTIC
 * le déclare ; l'administration vérifie puis accepte ou refuse. Suivi de la demande sur la même page.
 */
@Component({
  selector: 'app-role-request-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter],
  templateUrl: './role-request-page.html',
  styleUrls: ['../../documents/documents-public.css', './role-request-page.css'],
})
export class RoleRequestPage {
  private readonly service = inject(RoleRequestService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly grades = Object.entries(GRADE_LABEL);
  protected readonly gradeLabel = GRADE_LABEL;
  protected readonly maxAxes = MAX_AXES;
  protected readonly user = this.auth.user;
  /** Le compte a déjà accès à l'espace des membres (chercheur, admin, directeur). */
  protected readonly member = computed(() => !!this.user() && this.user()!.role !== 'ROLE_UTILISATEUR');

  protected readonly request = signal<RoleRequest | null | undefined>(undefined);
  protected readonly loadError = signal(false);
  protected readonly axes = toSignal(inject(RecommandationService).listerDomaines().pipe(catchError(() => of([] as DomaineSimple[]))),
    { initialValue: [] as DomaineSimple[] });

  protected readonly form = signal({ grade: '', telephone: '', institution: '', message: '' });
  protected readonly picked = signal<ReadonlySet<number>>(new Set());
  protected readonly submitted = signal(false);
  protected readonly busy = signal(false);
  protected readonly serverError = signal<string | null>(null);
  /** Nouvelle demande après un refus ou une annulation. */
  protected readonly again = signal(false);

  protected readonly errors = computed<Errors>(() => {
    const f = this.form();
    const e: Errors = {};
    if (!f.grade) e.grade = 'Choisissez votre grade.';
    if (!/^\+?[0-9 .-]{8,20}$/.test(f.telephone.trim())) e.telephone = 'Téléphone attendu : 8 à 20 chiffres (espaces, points et tirets acceptés).';
    if (!f.institution.trim()) e.institution = 'Indiquez votre établissement.';
    if (!this.picked().size) e.axes = 'Choisissez au moins un axe de recherche.';
    if (f.message.length > 1000) e.message = 'Le message ne doit pas dépasser 1 000 caractères.';
    return e;
  });
  protected readonly shown = computed<Errors>(() => (this.submitted() ? this.errors() : {}));

  protected readonly showForm = computed(() => {
    const r = this.request();
    if (r === undefined || this.member()) return false;
    return r === null || this.again() || r.statut === 'ANNULEE';
  });

  constructor() {
    inject(Title).setTitle('Demande de rôle chercheur · LIMTIC');
    this.load();
  }

  protected load(): void {
    this.loadError.set(false);
    this.service.mine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => this.request.set(r),
      error: () => { this.request.set(null); this.loadError.set(true); },
    });
  }

  protected when(iso: string | null): string {
    return iso ? WHEN.format(new Date(iso)) : '';
  }

  protected axesOf(r: RoleRequest): string {
    return r.axes.map(a => a.nom).join(', ') || '—';
  }

  protected set(key: 'grade' | 'telephone' | 'institution' | 'message', e: Event): void {
    const value = (e.target as HTMLInputElement).value;
    this.form.update(f => ({ ...f, [key]: value }));
  }

  protected toggle(id: number): void {
    this.picked.update(s => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else if (n.size < MAX_AXES) n.add(id);
      return n;
    });
  }

  protected submit(e: Event): void {
    e.preventDefault();
    this.submitted.set(true);
    this.serverError.set(null);
    if (Object.keys(this.errors()).length || this.busy()) {
      queueMicrotask(() => document.querySelector<HTMLElement>('.rr-form [aria-invalid="true"]')?.focus());
      return;
    }
    const f = this.form();
    this.busy.set(true);
    this.service.submit({ grade: f.grade, telephone: f.telephone.trim(), institution: f.institution.trim(), domaineIds: [...this.picked()], message: f.message.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => { this.busy.set(false); this.again.set(false); this.submitted.set(false); this.request.set(r); },
        error: err => { this.busy.set(false); this.serverError.set(httpErrorMessage(err, 'La demande n’a pas pu être envoyée. Réessayez.')); },
      });
  }

  protected cancel(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.service.cancel().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { this.busy.set(false); this.request.set(r); },
      error: err => { this.busy.set(false); this.serverError.set(httpErrorMessage(err, 'L’annulation a échoué.')); },
    });
  }

  /** Le nouveau rôle s'applique à la prochaine connexion. */
  protected relogin(): void {
    this.auth.deconnecter();
  }
}
