import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith } from 'rxjs';

import { AdminService } from '../../services/admin-service';
import { Captcha } from '../../contact/captcha/captcha';

type Domaines = { id: number; nom: string }[] | null | 'error';

/**
 * « Vos centres d'intérêt » : domaines (axes) à suivre, en puces sélectionnables. Étape 2 de l'inscription,
 * ou premier passage avec Google. Facultatif : modifiable ensuite dans le profil.
 */
@Component({
  selector: 'app-interests-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Captcha],
  template: `
    <div class="step">
      <p class="kicker" tabindex="-1">{{ context() === 'inscription' ? 'Étape 2 sur 2 : vos centres d’intérêt' : 'Dernière étape : vos centres d’intérêt' }}</p>
      <p class="lead" id="interests-lead">Choisissez les axes de recherche qui vous intéressent : les publications et actualités correspondantes vous seront proposées en priorité.</p>

      @let list = domaines();
      @if (list === null) {
        <div class="chips" aria-hidden="true">@for (i of [1, 2, 3, 4, 5]; track i) { <span class="chip chip--sk"></span> }</div>
        <span class="visually-hidden" role="status">Chargement des axes de recherche</span>
      } @else if (list === 'error') {
        <p class="note" role="status">Les axes de recherche n’ont pas pu être chargés. Vous pourrez les choisir plus tard dans votre profil.</p>
      } @else {
        <div class="chips" role="group" aria-labelledby="interests-lead">
          @for (d of list; track d.id) {
            <button type="button" class="chip" [class.is-on]="picked().has(d.id)" [attr.aria-pressed]="picked().has(d.id)" (click)="toggle(d.id)">
              @if (picked().has(d.id)) {
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              }
              {{ d.nom }}
            </button>
          }
        </div>
        <p class="count" aria-live="polite">{{ picked().size ? picked().size + ' axe' + (picked().size > 1 ? 's' : '') + ' sélectionné' + (picked().size > 1 ? 's' : '') : 'Aucun axe sélectionné' }}</p>
      }

      @if (error(); as e) {
        <p class="alert" role="alert">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 7.5v5.5M12 16.5h.01" stroke-linecap="round" /></svg>
          <span>{{ e }}</span>
        </p>
      }

      @if (context() === 'inscription') {
        <app-captcha (token)="captchaToken.emit($event)" />
      }

      <button type="button" class="submit" [disabled]="busy()" [attr.aria-busy]="busy()" (click)="confirm.emit([...picked()])">
        @if (busy()) { <span class="spinner" aria-hidden="true"></span> }
        {{ context() === 'inscription' ? 'Créer mon compte' : 'Enregistrer et continuer' }}
      </button>
      <div class="actions">
        @if (context() === 'inscription') {
          <button type="button" class="link" [disabled]="busy()" (click)="back.emit()">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            Modifier mes informations
          </button>
        } @else {
          <button type="button" class="link" [disabled]="busy()" (click)="skip.emit()">Passer cette étape</button>
        }
      </div>
    </div>
  `,
  styleUrl: '../auth-fields.css',
  styles: `
    :host { display: block; }
    .step { display: grid; gap: 14px; }
    .kicker:focus { outline: none; }
    .kicker { margin: 0; color: var(--limtic-green-ink); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
    .lead { margin: 0; color: var(--limtic-text-muted); font-size: 0.9rem; line-height: 1.5; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; padding: 0 14px; border: 1px solid var(--limtic-border); border-radius: var(--radius-pill); background: var(--limtic-white); color: var(--limtic-text); font: inherit; font-size: 0.875rem; font-weight: 550; text-align: left; cursor: pointer; transition: border-color 0.15s ease, background-color 0.15s ease; }
    .chip:hover { border-color: #C9D0D2; background: var(--limtic-bg); }
    .chip.is-on { border-color: var(--limtic-green-ink); background: var(--limtic-green-soft); color: var(--limtic-green-ink); }
    .chip:focus-visible { outline: 3px solid rgb(var(--limtic-green-rgb) / 0.35); outline-offset: 2px; }
    .chip--sk { width: 120px; border-color: transparent; background: var(--limtic-bg); cursor: default; animation: limtic-pulse 1.4s ease-in-out infinite; }
    .count { margin: -4px 0 0; color: var(--limtic-text-muted); font-size: 0.8125rem; }
    .note { margin: 0; padding: 11px 14px; border-radius: 10px; background: var(--limtic-bg); color: var(--limtic-text-muted); font-size: 0.875rem; line-height: 1.45; }
    .actions { display: flex; justify-content: center; }
    .actions .link { display: inline-flex; align-items: center; gap: 6px; font-size: 0.875rem; }
    .link:disabled { opacity: 0.5; cursor: default; }
    @media (prefers-reduced-motion: reduce) { .chip { transition: none; } .chip--sk { animation: none; } }
  `,
})
export class InterestsStep {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly context = input<'inscription' | 'google'>('inscription');
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly initial = input<number[]>([]);

  readonly confirm = output<number[]>();
  readonly back = output<void>();
  readonly skip = output<void>();
  /** Captcha ALTCHA de l'inscription (`null` tant qu'il n'est pas résolu ou s'il a expiré). */
  readonly captchaToken = output<string | null>();

  protected readonly picked = signal<ReadonlySet<number>>(new Set());
  protected readonly domaines = toSignal(inject(AdminService).getDomaines().pipe(
    map(list => list.map(d => ({ id: d.id, nom: d.nom })) as Domaines),
    catchError(() => of('error' as const)),
    startWith(null),
  ), { initialValue: null as Domaines });

  constructor() {
    afterNextRender(() => {
      this.picked.set(new Set(this.initial()));
      this.host.nativeElement.querySelector<HTMLElement>('.kicker')?.focus();
    });
  }

  protected toggle(id: number): void {
    this.picked.update(s => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
}
