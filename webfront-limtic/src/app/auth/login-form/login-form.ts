import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { AuthResponse } from '../../models/auth.model';
import { AuthService } from '../../services/auth-service';
import { authErrorMessage } from '../auth-redirect';
import { PasswordField } from '../password-field/password-field';

/** Connexion par e-mail et mot de passe (POST /api/auth/connexion), messages d'erreur génériques. */
@Component({
  selector: 'app-login-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, PasswordField],
  template: `
    <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate aria-labelledby="auth-title">
      <div class="field">
        <label class="label" for="login-email">Adresse e-mail</label>
        <input class="input" id="login-email" type="email" formControlName="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"
               placeholder="nom@exemple.com" [attr.aria-invalid]="invalid('email')" aria-describedby="login-email-error" />
        <p class="error" id="login-email-error" aria-live="polite">{{ invalid('email') ? emailError() : '' }}</p>
      </div>

      <div class="field">
        <div class="field__top">
          <label class="label" for="login-password">Mot de passe</label>
        </div>
        <app-password-field inputId="login-password" [control]="form.controls.motDePasse" autocomplete="current-password" placeholder="Votre mot de passe"
                            [invalid]="invalid('motDePasse')" describedBy="login-password-error" />
        <p class="error" id="login-password-error" aria-live="polite">{{ invalid('motDePasse') ? passwordError() : '' }}</p>
      </div>

      @if (error(); as e) {
        <p class="alert" role="alert">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 7.5v5.5M12 16.5h.01" stroke-linecap="round" /></svg>
          <span>{{ e }}</span>
        </p>
      }

      <button type="submit" class="submit" [disabled]="busy()" [attr.aria-busy]="busy()">
        @if (busy()) { <span class="spinner" aria-hidden="true"></span> Connexion… } @else { Se connecter }
      </button>
    </form>
  `,
  styleUrl: '../auth-fields.css',
})
export class LoginForm {
  private readonly auth = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly done = output<AuthResponse>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    motDePasse: ['', [Validators.required, Validators.minLength(6)]],
  });

  constructor() {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLInputElement>('#login-email')?.focus());
  }

  protected invalid(name: 'email' | 'motDePasse'): boolean {
    const c = this.form.controls[name];
    return c.invalid && c.touched;
  }

  protected emailError(): string {
    return this.form.controls.email.hasError('required') ? 'Saisissez votre adresse e-mail.' : 'Adresse e-mail invalide (ex. : nom@exemple.com).';
  }

  protected passwordError(): string {
    return this.form.controls.motDePasse.hasError('required') ? 'Saisissez votre mot de passe.' : 'Le mot de passe contient au moins 6 caractères.';
  }

  protected submit(): void {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const { email, motDePasse } = this.form.getRawValue();
    this.auth.connecter({ email: email.trim(), motDePasse }).subscribe({
      next: res => this.done.emit(res),
      error: err => {
        this.busy.set(false);
        this.error.set(authErrorMessage(err, 'connexion'));
        this.form.controls.motDePasse.reset();
        setTimeout(() => this.host.nativeElement.querySelector<HTMLInputElement>('#login-password')?.focus());
      },
    });
  }
}
