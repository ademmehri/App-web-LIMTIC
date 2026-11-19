import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

/**
 * Fournisseur de captcha interchangeable. Le jeton obtenu est envoyé avec le
 * formulaire ; sa vérification se fait toujours côté serveur.
 */
export interface CaptchaProvider {
  /** Libellé lisible (mentions, accessibilité). */
  readonly name: string;
  /** Affiche le défi dans `host` et appelle `onToken` à chaque nouvelle valeur (`null` si expiré). */
  mount(host: HTMLElement, onToken: (token: string | null) => void): Promise<void>;
  /** Réinitialise le défi (après un envoi ou une erreur). */
  reset(): void;
  destroy(): void;
}

export const CAPTCHA_PROVIDER = new InjectionToken<() => CaptchaProvider>('CAPTCHA_PROVIDER', {
  providedIn: 'root',
  factory: () => () => createProvider(),
});

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`captcha: ${src}`));
    document.head.appendChild(s);
  });
}

/** ALTCHA : preuve de travail calculée dans le navigateur, sans cookie ni service tiers. */
class AltchaProvider implements CaptchaProvider {
  readonly name = 'ALTCHA';
  private widget: HTMLElement & { reset?: () => void } | null = null;

  async mount(host: HTMLElement, onToken: (token: string | null) => void): Promise<void> {
    await import('altcha');
    const w = document.createElement('altcha-widget') as HTMLElement & { reset?: () => void };
    w.setAttribute('challengeurl', environment.captcha.challengeUrl);
    w.setAttribute('hidefooter', '');
    w.setAttribute('strings', JSON.stringify({
      label: 'Je ne suis pas un robot', verifying: 'Vérification…', verified: 'Vérifié',
      error: 'La vérification a échoué. Réessayez.', expired: 'Vérification expirée. Recommencez.',
    }));
    w.addEventListener('statechange', (e: Event) => {
      const d = (e as CustomEvent<{ state: string; payload?: string }>).detail;
      onToken(d.state === 'verified' ? d.payload ?? null : null);
    });
    host.appendChild(w);
    this.widget = w;
  }

  reset(): void { this.widget?.reset?.(); }
  destroy(): void { this.widget?.remove(); }
}

interface WidgetApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string | number;
  reset(id?: string | number): void;
}

/** reCAPTCHA (Google) ou hCaptcha : même interface `render` / `reset`. */
class HostedProvider implements CaptchaProvider {
  private id: string | number | undefined;
  constructor(readonly name: string, private readonly script: string, private readonly global: 'grecaptcha' | 'hcaptcha') {}

  async mount(host: HTMLElement, onToken: (token: string | null) => void): Promise<void> {
    await loadScript(this.script);
    const api = await new Promise<WidgetApi>(resolve => {
      const check = () => {
        const g = (window as unknown as Record<string, WidgetApi | undefined>)[this.global];
        if (g?.render) resolve(g); else setTimeout(check, 100);
      };
      check();
    });
    this.id = api.render(host, {
      sitekey: environment.captcha.siteKey,
      callback: (t: string) => onToken(t),
      'expired-callback': () => onToken(null),
      hl: 'fr',
    });
  }

  reset(): void {
    (window as unknown as Record<string, WidgetApi | undefined>)[this.global]?.reset(this.id);
  }

  destroy(): void {}
}

/** Développement uniquement : simple case à cocher, refusée par tout serveur réel. */
class DevProvider implements CaptchaProvider {
  readonly name = 'captcha de développement';
  private box: HTMLInputElement | null = null;

  async mount(host: HTMLElement, onToken: (token: string | null) => void): Promise<void> {
    const label = document.createElement('label');
    label.className = 'captcha-dev';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => onToken(box.checked ? 'dev-token' : null));
    label.append(box, ' Je ne suis pas un robot (captcha de développement)');
    host.appendChild(label);
    this.box = box;
  }

  reset(): void { if (this.box) this.box.checked = false; }
  destroy(): void {}
}

export function createProvider(): CaptchaProvider {
  switch (environment.captcha.provider) {
    case 'recaptcha': return new HostedProvider('reCAPTCHA', 'https://www.google.com/recaptcha/api.js?render=explicit&hl=fr', 'grecaptcha');
    case 'hcaptcha': return new HostedProvider('hCaptcha', 'https://js.hcaptcha.com/1/api.js?render=explicit&hl=fr', 'hcaptcha');
    case 'dev': return new DevProvider();
    default: return new AltchaProvider();
  }
}
