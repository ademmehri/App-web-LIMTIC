import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

let seq = 0;

/**
 * Icône « i » à côté d'un libellé : explication du champ au survol, au focus ou au clic, lue par les
 * lecteurs d'écran (`aria-describedby`). Échap la referme.
 */
@Component({
  selector: 'app-field-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="hint" [attr.aria-label]="'À propos : ' + label()" [attr.aria-describedby]="id" [attr.aria-expanded]="open()"
            (click)="open.set(!open())" (keydown.escape)="open.set(false)" (blur)="open.set(false)">i</button>
    <span class="bubble" role="tooltip" [id]="id" [class.is-open]="open()">{{ text() }}</span>
  `,
  styles: `
    :host { position: relative; display: inline-flex; vertical-align: middle; margin-left: 4px; }
    .hint {
      display: grid; place-items: center; width: 16px; height: 16px; padding: 0;
      border: 1.5px solid #AAB4B3; border-radius: 50%; background: none;
      color: var(--limtic-text-muted); font: inherit; font-size: 10px; font-style: italic; font-weight: 700; line-height: 1; cursor: help;
    }
    .hint:hover, .hint:focus-visible, .hint[aria-expanded='true'] { border-color: var(--limtic-green-ink); color: var(--limtic-green-ink); outline: none; }
    .bubble {
      position: absolute; bottom: calc(100% + 8px); left: 50%; z-index: 30; display: none; width: max-content; max-width: 260px;
      padding: 8px 10px; border-radius: 9px; background: var(--limtic-dark); color: var(--limtic-white);
      font-size: 12.5px; font-weight: 500; line-height: 1.45; transform: translateX(-50%);
    }
    .hint:hover + .bubble, .hint:focus-visible + .bubble, .bubble.is-open { display: block; }
  `,
})
export class FieldHint {
  protected readonly id = `fh-${++seq}`;
  readonly text = input.required<string>();
  readonly label = input('ce champ');
  protected readonly open = signal(false);
}
