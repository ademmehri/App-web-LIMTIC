import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { PasswordField } from '../password-field/password-field';

export interface RegisterDraft {
  nom: string;
  prenom: string;
  email: string;
  motDePasse: string;
  /** « Je suis membre du LIMTIC » : la demande de rôle chercheur s'ouvre après la création du compte. */
  membre: boolean;
}

const sameAs = (group: AbstractControl): ValidationErrors | null => {
  const pwd = group.get('motDePasse')?.value;
  const confirm = group.get('confirmation')?.value;
  return confirm && pwd !== confirm ? { mismatch: true } : null;
};

/** Solidité indicative : longueur, minuscules et majuscules, chiffres, caractères spéciaux. */
function strengthOf(p: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!p) return { score: 0, label: '' };
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p)) s++;
  const score = (p.length < 8 ? 1 : Math.min(4, Math.max(1, s - 1))) as 1 | 2 | 3 | 4;
  return { score, label: ['', 'Faible', 'Moyen', 'Bon', 'Excellent'][score] };
}

/**
 * Inscription, étape 1 sur 2 : identité, e-mail, mot de passe (solidité et confirmation) et acceptation de la
 * politique de confidentialité. Les centres d'intérêt suivent à l'étape 2 ; le compte est créé à la fin.
 */
@Component({
  selector: 'app-register-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, PasswordField],
  templateUrl: './register-form.html',
  styleUrls: ['../auth-fields.css', './register-form.css'],
})
export class RegisterForm {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Brouillon conservé quand on revient de l'étape 2. */
  readonly draft = input<RegisterDraft | null>(null);
  readonly next = output<RegisterDraft>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    nom: ['', [Validators.required, Validators.minLength(2)]],
    prenom: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    motDePasse: ['', [Validators.required, Validators.minLength(8)]],
    confirmation: ['', [Validators.required]],
    confidentialite: [false, [Validators.requiredTrue]],
    membre: [false],
  }, { validators: sameAs });

  private readonly password = toSignal(this.form.controls.motDePasse.valueChanges, { initialValue: '' });
  protected readonly strength = computed(() => strengthOf(this.password()));

  constructor() {
    afterNextRender(() => {
      const d = this.draft();
      if (d) this.form.patchValue({ ...d, confirmation: d.motDePasse, confidentialite: true });
      this.host.nativeElement.querySelector<HTMLInputElement>('#reg-nom')?.focus();
    });
  }

  protected invalid(name: 'nom' | 'prenom' | 'email' | 'motDePasse' | 'confirmation' | 'confidentialite'): boolean {
    const c = this.form.controls[name];
    if (name === 'confirmation') return c.touched && (c.invalid || this.form.hasError('mismatch'));
    return c.invalid && c.touched;
  }

  protected message(name: 'nom' | 'prenom' | 'email' | 'motDePasse' | 'confirmation' | 'confidentialite'): string {
    if (!this.invalid(name)) return '';
    const c = this.form.controls[name];
    switch (name) {
      case 'nom': return c.hasError('required') ? 'Saisissez votre nom.' : 'Au moins 2 caractères.';
      case 'prenom': return c.hasError('required') ? 'Saisissez votre prénom.' : 'Au moins 2 caractères.';
      case 'email': return c.hasError('required') ? 'Saisissez votre adresse e-mail.' : 'Adresse e-mail invalide (ex. : nom@exemple.com).';
      case 'motDePasse': return c.hasError('required') ? 'Choisissez un mot de passe.' : 'Au moins 8 caractères.';
      case 'confirmation': return c.hasError('required') ? 'Saisissez à nouveau le mot de passe.' : 'Les deux mots de passe ne correspondent pas.';
      case 'confidentialite': return 'Acceptez la politique de confidentialité pour créer un compte.';
    }
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const v = this.form.getRawValue();
    this.next.emit({ nom: v.nom.trim(), prenom: v.prenom.trim(), email: v.email.trim(), motDePasse: v.motDePasse, membre: v.membre });
  }
}
