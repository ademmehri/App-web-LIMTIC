import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, output, signal, viewChild } from '@angular/core';

import { GoogleAuthService } from '../google-auth.service';

/**
 * Bouton officiel « Continuer avec Google », rendu par Google Identity Services (charte Google respectée,
 * aucun bouton imité). Chargé seulement dans le navigateur ; émet le jeton d'identité à transmettre au serveur.
 */
@Component({
  selector: 'app-google-signin-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="slot" #slot [class.is-ready]="ready()"></div>
    @if (!ready() && !failed()) { <span class="placeholder" aria-hidden="true"></span> }
    @if (failed()) { <p class="fail" role="status">La connexion avec Google est momentanément indisponible.</p> }
  `,
  styles: `
    :host { position: relative; display: block; min-height: 44px; }
    .slot { display: flex; justify-content: center; min-height: 44px; }
    .placeholder { position: absolute; inset: 0; border: 1px solid var(--limtic-border); border-radius: 4px; background: var(--limtic-bg); animation: limtic-pulse 1.4s ease-in-out infinite; }
    .fail { margin: 0; color: var(--limtic-text-muted); font-size: 0.8125rem; text-align: center; }
    @media (prefers-reduced-motion: reduce) { .placeholder { animation: none; } }
  `,
})
export class GoogleSigninButton {
  private readonly google = inject(GoogleAuthService);
  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly slot = viewChild.required<ElementRef<HTMLElement>>('slot');

  readonly credential = output<string>();

  protected readonly ready = signal(false);
  protected readonly failed = signal(false);

  constructor() {
    let width = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let observer: ResizeObserver | null = null;
    const draw = () => {
      width = this.host.nativeElement.clientWidth || 380;
      this.google.render(this.slot().nativeElement, c => this.zone.run(() => this.credential.emit(c)), width)
        .then(() => this.ready.set(true))
        .catch(() => this.failed.set(true));
    };
    afterNextRender(() => {
      draw();
      observer = new ResizeObserver(() => {
        if (!this.ready() || Math.abs(this.host.nativeElement.clientWidth - width) < 24) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(draw, 200);
      });
      observer.observe(this.host.nativeElement);
    });
    inject(DestroyRef).onDestroy(() => {
      observer?.disconnect();
      if (timer) clearTimeout(timer);
      this.google.cancel();
    });
  }
}
