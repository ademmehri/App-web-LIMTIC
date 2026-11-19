import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { AuthService } from '../../../services/auth-service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';

/** « Mon profil » : identité du compte (PUT /api/compte/moi) et mot de passe (PUT /api/compte/moi/mot-de-passe). */
@Component({
  selector: 'app-profile-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.css',
})
export class ProfilePage {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly savingIdentity = signal(false);
  protected readonly savingPassword = signal(false);

  protected readonly identity = this.fb.group({
    prenom: [this.auth.user()?.prenom ?? '', [Validators.required, Validators.maxLength(100)]],
    nom: [this.auth.user()?.nom ?? '', [Validators.required, Validators.maxLength(100)]],
    email: [this.auth.user()?.email ?? '', [Validators.required, Validators.email, Validators.maxLength(150)]],
  });

  protected readonly password = this.fb.group({
    ancien: ['', Validators.required],
    nouveau: ['', [Validators.required, Validators.minLength(8)]],
    confirmation: ['', Validators.required],
  });

  protected invalid(group: 'identity' | 'password', name: string): boolean {
    const form: AbstractControl = this[group];
    const c = form.get(name);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  protected mismatch(): boolean {
    const { nouveau, confirmation } = this.password.getRawValue();
    return this.password.controls.confirmation.touched && !!confirmation && nouveau !== confirmation;
  }

  protected saveIdentity(): void {
    if (this.identity.invalid) { this.identity.markAllAsTouched(); return; }
    this.savingIdentity.set(true);
    this.auth.modifierProfil(this.identity.getRawValue()).subscribe({
      next: () => {
        this.savingIdentity.set(false);
        this.identity.markAsPristine();
        this.toast.success('Profil mis à jour.');
      },
      error: err => {
        this.savingIdentity.set(false);
        this.toast.error(httpErrorMessage(err, 'La mise à jour du profil a échoué.'));
      },
    });
  }

  protected savePassword(): void {
    if (this.password.invalid || this.mismatch()) { this.password.markAllAsTouched(); return; }
    const { ancien, nouveau } = this.password.getRawValue();
    this.savingPassword.set(true);
    this.auth.changerMotDePasse(ancien, nouveau).subscribe({
      next: () => {
        this.savingPassword.set(false);
        this.password.reset();
        this.toast.success('Mot de passe modifié.');
      },
      error: err => {
        this.savingPassword.set(false);
        this.toast.error(httpErrorMessage(err, 'Le changement de mot de passe a échoué. Vérifiez votre mot de passe actuel.'));
      },
    });
  }
}
