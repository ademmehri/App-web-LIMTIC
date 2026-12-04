import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { switchMap } from 'rxjs';

import { AuthService } from '../../services/auth-service';
import { SiteSettingsService } from '../../services/site-settings.service';
import { destinationAfterLogin } from '../auth-redirect';
import { PasswordField } from '../password-field/password-field';

type Field = 'ancien' | 'nouveau' | 'confirmation';

function passwordsCheck(group: AbstractControl): ValidationErrors | null {
  const { ancien, nouveau, confirmation } = group.value as Record<Field, string>;
  const errors: ValidationErrors = {};
  if (nouveau && ancien && nouveau === ancien) errors['same'] = true;
  if (confirmation && nouveau !== confirmation) errors['mismatch'] = true;
  return Object.keys(errors).length ? errors : null;
}

/**
 * Changement obligatoire d'un mot de passe provisoire (BUG-13) : premier administrateur ou compte créé par
 * l'administration. Tant qu'il n'est pas changé, le serveur refuse toute autre requête protégée
 * (403 MOT_DE_PASSE_PROVISOIRE). Le changement invalide les jetons : reconnexion avec le nouveau mot de passe.
 */
@Component({
  selector: 'app-password-change-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, PasswordField],
  template: `
    <main class="page">
      <div class="box">
        <img [src]="site.logo()" width="200" height="200" alt="" class="logo" />
        <div class="intro">
          <h1 class="title" id="pwd-title">Choisissez votre mot de passe</h1>
          <p class="lead">Votre compte a été créé avec un mot de passe provisoire. Remplacez-le pour accéder à votre espace.</p>
        </div>

        <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate aria-labelledby="pwd-title">
          <div class="field">
            <label class="label" for="pwd-ancien">Mot de passe provisoire</label>
            <app-password-field inputId="pwd-ancien" [control]="form.controls.ancien" autocomplete="current-password"
                                [invalid]="invalid('ancien')" describedBy="pwd-ancien-error" />
            <p class="error" id="pwd-ancien-error" aria-live="polite">{{ invalid('ancien') ? 'Saisissez le mot de passe provisoire.' : '' }}</p>
          </div>

          <div class="field">
            <label class="label" for="pwd-nouveau">Nouveau mot de passe</label>
            <app-password-field inputId="pwd-nouveau" [control]="form.controls.nouveau" autocomplete="new-password"
                                [invalid]="invalid('nouveau')" describedBy="pwd-nouveau-error" />
            <p class="error" id="pwd-nouveau-error" aria-live="polite">{{ invalid('nouveau') ? nouveauError() : '' }}</p>
          </div>

          <div class="field">
            <label class="label" for="pwd-confirmation">Confirmation</label>
            <app-password-field inputId="pwd-confirmation" [control]="form.controls.confirmation" autocomplete="new-password"
                                [invalid]="invalid('confirmation')" describedBy="pwd-confirmation-error" />
            <p class="error" id="pwd-confirmation-error" aria-live="polite">{{ invalid('confirmation') ? confirmationError() : '' }}</p>
          </div>

          @if (error(); as e) {
            <p class="alert" role="alert">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 7.5v5.5M12 16.5h.01" stroke-linecap="round" /></svg>
              <span>{{ e }}</span>
            </p>
          }

          <button type="submit" class="submit" [disabled]="busy()" [attr.aria-busy]="busy()">
            @if (busy()) { <span class="spinner" aria-hidden="true"></span> Enregistrement… } @else { Enregistrer le mot de passe }
          </button>
        </form>

        <button type="button" class="logout" (click)="auth.deconnecter()">Se déconnecter</button>
      </div>
    </main>
  `,
  styleUrl: '../auth-fields.css',
  styles: `
    :host { display: block; min-height: 100vh; min-height: 100dvh; background: var(--limtic-white); }
    .page { display: grid; place-items: center; min-height: 100vh; min-height: 100dvh; padding: 32px 16px; }
    .box { display: grid; gap: 22px; width: 100%; max-width: 400px; }
    .logo { justify-self: center; width: auto; height: 48px; object-fit: contain; }
    .intro { display: grid; gap: 6px; text-align: center; }
    .title { margin: 0; color: var(--limtic-text); font-size: 1.625rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1.2; }
    .lead { margin: 0; color: var(--limtic-text-muted); font-size: 0.9375rem; line-height: 1.5; }
    .logout { justify-self: center; padding: 6px 10px; border: 0; border-radius: 8px; background: none; color: var(--limtic-text-muted); font: inherit; font-size: 0.875rem; font-weight: 600; cursor: pointer; }
    .logout:hover { background: var(--limtic-bg); color: var(--limtic-text); }
    .logout:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.4); outline-offset: 2px; }
  `,
})
export class PasswordChangePage {
  protected readonly auth = inject(AuthService);
  protected readonly site = inject(SiteSettingsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    ancien: ['', Validators.required],
    nouveau: ['', [Validators.required, Validators.minLength(8)]],
    confirmation: ['', Validators.required],
  }, { validators: passwordsCheck });

  constructor() {
    inject(Title).setTitle(`Nouveau mot de passe · ${this.site.identity().acronyme}`);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLInputElement>('#pwd-ancien')?.focus());
  }

  protected invalid(name: Field): boolean {
    const c = this.form.controls[name];
    if (!c.touched) return false;
    if (c.invalid) return true;
    if (name === 'nouveau') return this.form.hasError('same');
    if (name === 'confirmation') return this.form.hasError('mismatch');
    return false;
  }

  protected nouveauError(): string {
    const c = this.form.controls.nouveau;
    if (c.hasError('required')) return 'Saisissez un nouveau mot de passe.';
    if (c.hasError('minlength')) return 'Le mot de passe contient au moins 8 caractères.';
    return 'Le nouveau mot de passe doit être différent du mot de passe provisoire.';
  }

  protected confirmationError(): string {
    return this.form.controls.confirmation.hasError('required') ? 'Confirmez le nouveau mot de passe.' : 'Les deux mots de passe ne correspondent pas.';
  }

  protected submit(): void {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const email = this.auth.user()?.email;
    if (!email) { this.auth.deconnecter(); return; }
    const { ancien, nouveau } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.auth.changerMotDePasse(ancien, nouveau).pipe(
      // Les jetons sont invalidés par le changement : nouvelle session avec le nouveau mot de passe
      switchMap(() => this.auth.connecter({ email, motDePasse: nouveau })),
    ).subscribe({
      next: user => this.router.navigateByUrl(destinationAfterLogin(user, this.route.snapshot.queryParamMap.get('redirect'))),
      error: err => {
        this.busy.set(false);
        const status = (err as { status?: number })?.status;
        this.error.set(status === 400 || status === 401
          ? 'Le mot de passe provisoire est incorrect, ou le nouveau mot de passe n’est pas accepté.'
          : status === 0 ? 'Impossible de contacter le serveur. Vérifiez votre connexion puis réessayez.'
          : 'Le changement n’a pas abouti. Réessayez dans un instant.');
      },
    });
  }
}
