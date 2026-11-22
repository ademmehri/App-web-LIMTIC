import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';

import { environment } from '../../environments/environment';

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

interface CredentialResponse {
  credential?: string;
}

interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    callback: (r: CredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
    itp_support?: boolean;
  }): void;
  renderButton(parent: HTMLElement, options: {
    type?: 'standard' | 'icon';
    theme?: 'outline' | 'filled_blue' | 'filled_black';
    size?: 'large' | 'medium' | 'small';
    text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
    shape?: 'rectangular' | 'pill' | 'circle' | 'square';
    logo_alignment?: 'left' | 'center';
    width?: number;
    locale?: string;
  }): void;
  cancel(): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

/**
 * Google Identity Services : chargement du script officiel (navigateur seulement, à la demande) et rendu du
 * bouton officiel. Ne crée aucune session : le jeton d'identité est transmis au serveur, qui le vérifie.
 */
@Injectable({ providedIn: 'root' })
export class GoogleAuthService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private loading: Promise<GoogleAccountsId> | null = null;

  readonly clientId = environment.googleClientId;
  /** Bouton affiché seulement si un identifiant client est configuré. */
  readonly enabled = !!environment.googleClientId;

  /** Affiche le bouton officiel dans `host` ; `onCredential` reçoit le jeton d'identité. */
  async render(host: HTMLElement, onCredential: (credential: string) => void, width: number): Promise<void> {
    if (!this.enabled || !this.browser) return;
    const id = await this.load();
    id.initialize({
      client_id: this.clientId,
      callback: r => { if (r.credential) onCredential(r.credential); },
      ux_mode: 'popup',
      auto_select: false,
      cancel_on_tap_outside: true,
      context: 'signin',
      itp_support: true,
    });
    id.renderButton(host, {
      type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular',
      logo_alignment: 'center', width: Math.round(Math.min(400, Math.max(200, width))), locale: 'fr',
    });
  }

  cancel(): void {
    if (this.browser) this.document.defaultView?.google?.accounts.id.cancel();
  }

  private load(): Promise<GoogleAccountsId> {
    const win = this.document.defaultView!;
    if (win.google?.accounts?.id) return Promise.resolve(win.google.accounts.id);
    this.loading ??= new Promise<GoogleAccountsId>((resolve, reject) => {
      const script = this.document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => (win.google?.accounts?.id ? resolve(win.google.accounts.id) : reject(new Error('gsi-unavailable')));
      script.onerror = () => { this.loading = null; script.remove(); reject(new Error('gsi-unavailable')); };
      this.document.head.appendChild(script);
    });
    return this.loading;
  }
}
