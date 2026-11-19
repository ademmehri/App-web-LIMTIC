import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { AxisPhoto, AxisStatement } from '../../models/axis.model';
import { sanitizeRichText } from '../../director/rich-text';
import { AxisImage } from '../axis-image/axis-image';

/** Découpe la phrase forte en segments, les mots mis en valeur étant marqués. */
export function statementParts(s: AxisStatement): { text: string; strong: boolean }[] {
  const marks = s.motsEnValeur.map(m => m.trim()).filter(Boolean)
    .map(m => ({ m, i: s.texte.indexOf(m) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i);
  const parts: { text: string; strong: boolean }[] = [];
  let cursor = 0;
  for (const { m, i } of marks) {
    if (i < cursor) continue;
    if (i > cursor) parts.push({ text: s.texte.slice(cursor, i), strong: false });
    parts.push({ text: m, strong: true });
    cursor = i + m.length;
  }
  if (cursor < s.texte.length) parts.push({ text: s.texte.slice(cursor), strong: false });
  return parts;
}

/** « Ambition » : présentation détaillée et phrase forte, rédigées dans l'administration. */
@Component({
  selector: 'app-axis-ambition',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  template: `
    <div class="inner" [class.inner--single]="!parts().length">
      <div class="text">
        <h2 class="title" id="ambition-title">Ambition</h2>
        @if (html()) { <div class="body limtic-rich" [innerHTML]="html()"></div> }
        <a class="link" [routerLink]="[]" fragment="publications">
          Voir les publications de l’axe <app-icon name="arrow" [size]="16" />
        </a>
      </div>
      @if (parts().length) {
        <figure class="statement">
          <span class="statement__photo" aria-hidden="true">
            <app-axis-image [src]="photo()?.url ?? null" alt="" tone="dark" sizes="14vw" />
          </span>
          <blockquote class="statement__text">
            @for (p of parts(); track $index) {@if (p.strong) {<em>{{ p.text }}</em>} @else {<span>{{ p.text }}</span>}}
          </blockquote>
        </figure>
      }
    </div>
  `,
  host: { role: 'region', 'aria-labelledby': 'ambition-title' },
  styleUrl: './axis-ambition.css',
})
export class AxisAmbition {
  readonly presentation = input<string | null>(null);
  readonly statement = input<AxisStatement | null>(null);
  readonly photo = input<AxisPhoto | null>(null);

  protected readonly html = computed(() => sanitizeRichText(this.presentation()));
  protected readonly parts = computed(() => {
    const s = this.statement();
    return s?.texte.trim() ? statementParts(s) : [];
  });
}
