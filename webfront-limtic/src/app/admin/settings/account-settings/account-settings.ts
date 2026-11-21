import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, signal } from '@angular/core';
import { Observable, concat, defer, last, map, of } from 'rxjs';

import { AuthService } from '../../../services/auth-service';
import { Avatar } from '../../ui/avatar/avatar';
import { SettingsSection } from '../settings-section/settings-section';
import { EMAIL, SETTINGS_TAB, SettingsTab } from '../settings-tab';

interface Identity { prenom: string; nom: string; email: string }

const LEVELS = ['Très faible', 'Faible', 'Moyen', 'Solide', 'Très solide'] as const;

/** Solidité d'un mot de passe, de 0 à 4 (longueur, majuscules et minuscules, chiffres, symboles). */
export function strength(pw: string): number {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^\w\s]/.test(pw)) s++;
  return Math.min(4, pw.length < 8 ? Math.min(s, 1) : s);
}

/**
 * Onglet « Mon compte », ouvert à tous les utilisateurs du back-office :
 * PUT /api/compte/moi (prénom, nom, e-mail) et PUT /api/compte/moi/mot-de-passe.
 */
@Component({
  selector: 'app-account-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSection, Avatar],
  templateUrl: './account-settings.html',
  styleUrl: './account-settings.css',
  providers: [{ provide: SETTINGS_TAB, useExisting: forwardRef(() => AccountSettings) }],
})
export class AccountSettings implements SettingsTab {
  private readonly auth = inject(AuthService);

  private readonly saved = computed<Identity>(() => {
    const u = this.auth.user();
    return { prenom: u?.prenom ?? '', nom: u?.nom ?? '', email: u?.email ?? '' };
  });
  protected readonly identity = signal<Identity>({ ...this.saved() });
  protected readonly ancien = signal('');
  protected readonly nouveau = signal('');
  protected readonly confirmation = signal('');
  protected readonly show = signal(false);
  protected readonly touched = signal(false);

  protected readonly fullName = computed(() => `${this.identity().prenom} ${this.identity().nom}`.trim() || '?');
  protected readonly score = computed(() => strength(this.nouveau()));
  protected readonly level = computed(() => LEVELS[this.score()]);
  protected readonly bars = [1, 2, 3, 4];

  private readonly identityChanged = computed(() => JSON.stringify(this.trimmed()) !== JSON.stringify(this.saved()));
  private readonly passwordTyped = computed(() => !!(this.ancien() || this.nouveau() || this.confirmation()));
  private readonly trimmed = computed<Identity>(() => {
    const i = this.identity();
    return { prenom: i.prenom.trim(), nom: i.nom.trim(), email: i.email.trim() };
  });

  protected readonly errors = computed(() => {
    const i = this.trimmed();
    const e: Partial<Record<keyof Identity | 'ancien' | 'nouveau' | 'confirmation', string>> = {};
    if (!i.prenom) e.prenom = 'Indiquez votre prénom.';
    if (!i.nom) e.nom = 'Indiquez votre nom.';
    if (!EMAIL.test(i.email)) e.email = 'Adresse e-mail invalide : vérifiez le « @ » et le nom de domaine.';
    if (this.passwordTyped()) {
      if (!this.ancien()) e.ancien = 'Indiquez votre mot de passe actuel.';
      if (this.nouveau().length < 8) e.nouveau = 'Au moins 8 caractères. Mélangez lettres, chiffres et symboles.';
      else if (this.nouveau() === this.ancien()) e.nouveau = 'Le nouveau mot de passe doit être différent de l’actuel.';
      if (this.confirmation() !== this.nouveau()) e.confirmation = 'Les deux mots de passe ne sont pas identiques.';
    }
    return e;
  });

  readonly valid = computed(() => Object.keys(this.errors()).length === 0);
  readonly dirty = computed(() => this.identityChanged() || this.passwordTyped());

  protected set(key: keyof Identity, value: string): void {
    this.identity.update(i => ({ ...i, [key]: value }));
  }

  /** Erreur visible : après la première tentative d'enregistrement, ou dès qu'un champ est rempli. */
  protected shown(key: keyof ReturnType<AccountSettings['errors']>, value: string): string | undefined {
    const pw = key === 'ancien' || key === 'nouveau' || key === 'confirmation';
    return this.touched() || value || (pw && this.passwordTyped()) ? this.errors()[key] : undefined;
  }

  save(): Observable<void> {
    this.touched.set(true);
    const steps: Observable<unknown>[] = [];
    if (this.identityChanged()) steps.push(defer(() => this.auth.modifierProfil(this.trimmed())));
    if (this.passwordTyped()) steps.push(defer(() => this.auth.changerMotDePasse(this.ancien(), this.nouveau())));
    return concat(of(null), ...steps).pipe(last(), map(() => this.reset()));
  }

  reset(): void {
    this.identity.set({ ...this.saved() });
    this.ancien.set('');
    this.nouveau.set('');
    this.confirmation.set('');
    this.touched.set(false);
  }
}
