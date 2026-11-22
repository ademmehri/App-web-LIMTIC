import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { FileFormat } from '../../../../models/report.model';
import { FORMAT_META } from '../../../../report/report-output';

/** Icône de fichier par format : Word bleu, PDF rouge doux, Excel vert, ZIP gris ; libellé lisible dessous. */
@Component({
  selector: 'app-format-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="size()" [attr.height]="size() * 1.2" viewBox="0 0 30 36" aria-hidden="true" focusable="false">
      <path class="sheet" d="M4 1h15l10 10v21a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z" />
      <path class="fold" d="M19 1v7a3 3 0 0 0 3 3h7" />
      <rect class="tag" x="0" y="19" width="24" height="11" rx="2.5" />
      <text class="txt" x="12" y="27.2">{{ short() }}</text>
    </svg>
    <span class="visually-hidden">{{ label() }}</span>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    .sheet { fill: var(--limtic-white); stroke: #C9D0CF; stroke-width: 1.2; }
    .fold { fill: #EEF1F0; stroke: #C9D0CF; stroke-width: 1.2; }
    .txt { fill: var(--limtic-white); font-size: 7.6px; font-weight: 800; letter-spacing: 0.02em; text-anchor: middle; font-family: inherit; }
    :host(.f-DOCX) .tag { fill: #2B5C9E; }
    :host(.f-PDF) .tag { fill: #C2453B; }
    :host(.f-XLSX) .tag { fill: #2E7A22; }
    :host(.f-ZIP) .tag { fill: #6B7878; }
  `,
  host: { '[class]': '"f-" + format()' },
})
export class FormatIcon {
  readonly format = input.required<FileFormat>();
  readonly size = input(30);

  protected readonly short = computed(() => ({ DOCX: 'DOC', PDF: 'PDF', XLSX: 'XLS', ZIP: 'ZIP' })[this.format()]);
  protected readonly label = computed(() => `Fichier ${FORMAT_META[this.format()].label}`);
}
