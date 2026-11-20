import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';

/**
 * Indicateur d'étapes horizontal : étape active en vert, étapes terminées cochées.
 * Une étape terminée se rouvre au clic, sauf une fois l'import lancé (`locked`).
 */
@Component({
  selector: 'app-import-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <ol class="steps">
      @for (label of steps(); track label; let i = $index) {
        @let done = i < current();
        @let reachable = done && !locked();
        <li class="step" [class.is-active]="i === current()" [class.is-done]="done">
          @if (reachable) {
            <button type="button" class="step__body" (click)="go.emit(i)">
              <span class="step__num" aria-hidden="true"><app-icon name="check" [size]="14" /></span>
              <span class="step__label">{{ label }}<span class="visually-hidden"> (terminée, revenir à cette étape)</span></span>
            </button>
          } @else {
            <span class="step__body" [attr.aria-current]="i === current() ? 'step' : null">
              <span class="step__num" aria-hidden="true">
                @if (done) { <app-icon name="check" [size]="14" /> } @else { {{ i + 1 }} }
              </span>
              <span class="step__label">{{ label }}<span class="visually-hidden">{{ done ? ' (terminée)' : i === current() ? ' (étape en cours)' : '' }}</span></span>
            </span>
          }
        </li>
      }
    </ol>
  `,
  styleUrl: './import-stepper.css',
})
export class ImportStepper {
  readonly steps = input.required<string[]>();
  readonly current = input.required<number>();
  readonly locked = input(false);

  readonly go = output<number>();
}
