import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

/** Champ mot de passe avec bouton « Afficher / Masquer » (état annoncé par `aria-pressed`). */
@Component({
  selector: 'app-password-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <div class="wrap">
      <input class="input" [id]="inputId()" [type]="visible() ? 'text' : 'password'" [formControl]="control()" [attr.autocomplete]="autocomplete()"
             [attr.placeholder]="placeholder() || null" [attr.aria-invalid]="invalid()" [attr.aria-describedby]="describedBy() || null"
             autocapitalize="off" spellcheck="false" />
      <button type="button" class="toggle" [attr.aria-pressed]="visible()" [attr.aria-controls]="inputId()" (click)="visible.set(!visible())"
              [attr.aria-label]="visible() ? 'Masquer le mot de passe' : 'Afficher le mot de passe'">
        @if (visible()) {
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.5 9.5 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-2.6 3.4M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 19 12 19c1.6 0 3-.4 4.2-1" /></svg>
        } @else {
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="2.8" /></svg>
        }
      </button>
    </div>
  `,
  styleUrl: '../auth-fields.css',
  styles: `
    :host { display: block; }
    .wrap { position: relative; }
    .input { padding-right: 46px; }
    .toggle { position: absolute; top: 4px; right: 4px; display: grid; place-items: center; width: 36px; height: 36px; border: 0; border-radius: 8px; background: none; color: var(--limtic-text-muted); cursor: pointer; }
    .toggle:hover { background: var(--limtic-bg); color: var(--limtic-text); }
    .toggle:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.35); outline-offset: 0; }
    .toggle svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class PasswordField {
  readonly control = input.required<FormControl<string>>();
  readonly inputId = input.required<string>();
  readonly autocomplete = input<'current-password' | 'new-password'>('current-password');
  readonly placeholder = input('');
  readonly invalid = input(false);
  readonly describedBy = input('');

  protected readonly visible = signal(false);
}
