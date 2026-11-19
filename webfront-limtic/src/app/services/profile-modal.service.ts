import { Injectable, signal } from '@angular/core';

/**
 * Permet à une page d'ouvrir la fenêtre « Mon profil » de la navbar
 * (domaines d'intérêt utilisés par les recommandations).
 */
@Injectable({ providedIn: 'root' })
export class ProfileModalService {
  /** Incrémenté à chaque demande d'ouverture. */
  readonly requests = signal(0);

  /** Incrémenté quand les domaines d'intérêt ont été enregistrés. */
  readonly saved = signal(0);

  open(): void {
    this.requests.update(n => n + 1);
  }

  notifySaved(): void {
    this.saved.update(n => n + 1);
  }
}
