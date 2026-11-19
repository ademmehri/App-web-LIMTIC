import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone, PLATFORM_ID, afterNextRender, inject, output, signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CAPTCHA_PROVIDER, CaptchaProvider } from './captcha-provider';

/** Zone du captcha ; le fournisseur n'est chargé que dans le navigateur. */
@Component({
  selector: 'app-captcha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #host class="captcha"></div>
    @if (failed()) { <p class="captcha__error">La vérification anti-robot n’a pas pu être chargée. Rechargez la page.</p> }
  `,
  styles: `
    :host { display: block; }
    .captcha { min-height: 56px; }
    .captcha__error { margin: 6px 0 0; color: var(--limtic-danger); font-size: 0.8125rem; }
  `,
})
export class Captcha {
  readonly token = output<string | null>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly zone = inject(NgZone);
  protected readonly failed = signal(false);
  private provider: CaptchaProvider | null = null;

  constructor() {
    const create = inject(CAPTCHA_PROVIDER);
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    afterNextRender(() => {
      if (!browser) return;
      this.provider = create();
      this.provider.mount(this.host().nativeElement, t => this.zone.run(() => this.token.emit(t)))
        .catch(() => this.failed.set(true));
    });
    inject(DestroyRef).onDestroy(() => this.provider?.destroy());
  }

  reset(): void {
    this.provider?.reset();
    this.token.emit(null);
  }
}
