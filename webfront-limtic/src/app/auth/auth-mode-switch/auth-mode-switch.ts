import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export type AuthMode = 'connexion' | 'inscription';

/** Contrôle segmenté Connexion / Inscription, synchronisé avec `?mode=` par la page. */
@Component({
  selector: 'app-auth-mode-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="switch" role="group" aria-label="Choisir entre connexion et inscription">
      <button type="button" class="opt" [attr.aria-pressed]="mode() === 'connexion'" (click)="change.emit('connexion')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H4" /></svg>
        Connexion
      </button>
      <button type="button" class="opt" [attr.aria-pressed]="mode() === 'inscription'" (click)="change.emit('inscription')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 8v6M22 11h-6" /></svg>
        Inscription
      </button>
    </div>
  `,
  styles: `
    :host { display: flex; justify-content: center; }
    .switch { display: inline-grid; grid-template-columns: 1fr 1fr; padding: 4px; border: 1px solid var(--limtic-border); border-radius: 12px; background: var(--limtic-bg); }
    .opt { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 132px; height: 36px; padding: 0 14px; border: 0; border-radius: 9px; background: none; color: var(--limtic-text-muted); font: inherit; font-size: 0.875rem; font-weight: 600; cursor: pointer; transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease; }
    .opt:hover { color: var(--limtic-text); }
    .opt[aria-pressed='true'] { background: var(--limtic-white); color: var(--limtic-text); box-shadow: 0 1px 2px rgb(var(--limtic-dark-rgb) / 0.1), 0 0 0 1px rgb(var(--limtic-dark-rgb) / 0.04); }
    .opt:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.35); outline-offset: 1px; }
    .opt svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    @media (max-width: 380px) { .opt { min-width: 0; } }
    @media (prefers-reduced-motion: reduce) { .opt { transition: none; } }
  `,
})
export class AuthModeSwitch {
  readonly mode = input.required<AuthMode>();
  readonly change = output<AuthMode>();
}
