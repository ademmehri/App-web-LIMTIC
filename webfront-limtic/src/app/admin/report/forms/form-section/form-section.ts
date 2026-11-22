import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Section d'un formulaire : titre, phrase d'aide grise, contenu ; un filet la sépare de la suivante. */
@Component({
  selector: 'app-form-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="sec">
      <legend class="sec__title">{{ heading() }}</legend>
      @if (help()) { <p class="sec__help">{{ help() }}</p> }
      <div class="sec__body"><ng-content /></div>
    </fieldset>
  `,
  styles: `
    :host { display: block; }
    :host + :host .sec { padding-top: 24px; border-top: 1px solid var(--bo-line); }
    .sec { min-width: 0; margin: 0 0 24px; padding: 0; border: 0; }
    .sec__title { padding: 0; font-size: 15px; font-weight: 700; }
    .sec__help { margin: 4px 0 0; color: var(--limtic-text-muted); font-size: 13px; line-height: 1.5; }
    .sec__body { margin-top: 16px; }
  `,
})
export class FormSection {
  readonly heading = input.required<string>();
  readonly help = input('');
}
