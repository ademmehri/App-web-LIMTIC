import { CanDeactivateFn } from '@angular/router';

/** Écran qui peut demander confirmation avant d'être quitté. */
export interface LeaveGuarded {
  canLeave(): boolean | Promise<boolean>;
}

/** Garde de sortie des paramètres : confirmation avant de quitter des modifications non enregistrées. */
export const unsavedSettingsGuard: CanDeactivateFn<LeaveGuarded> = page => page.canLeave();
