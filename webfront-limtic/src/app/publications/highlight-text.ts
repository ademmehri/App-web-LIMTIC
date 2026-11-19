import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TextSegment } from './text-utils';

/** Texte dont les termes recherchés sont en gras (sans innerHTML). */
@Component({
  selector: 'app-highlight-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (s of segments(); track $index) {@if (s.hit) {<strong class="hl">{{ s.text }}</strong>} @else {<span>{{ s.text }}</span>}}`,
  styles: `:host { display: inline; } .hl { font-weight: 700; }`,
})
export class HighlightText {
  readonly segments = input.required<TextSegment[]>();
}
