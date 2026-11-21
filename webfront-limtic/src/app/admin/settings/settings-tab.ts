import { InjectionToken, Signal } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Contrat d'un onglet des paramètres : la page lit `dirty` et `valid` pour son bouton
 * « Enregistrer » et la barre des modifications, et appelle `save()` / `reset()`.
 * Chaque onglet le fournit avec `{ provide: SETTINGS_TAB, useExisting: … }`.
 */
export interface SettingsTab {
  readonly dirty: Signal<boolean>;
  readonly valid: Signal<boolean>;
  save(): Observable<void>;
  reset(): void;
}

export const SETTINGS_TAB = new InjectionToken<SettingsTab>('SETTINGS_TAB');

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE = /^\+?[\d\s().-]{6,20}$/;
