import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { formatSize } from '../../ui/file-dropzone/file-dropzone';
import { DiffField, DiffSide } from './audit-diff';

/**
 * Un champ comparé sur deux colonnes : avant (passages supprimés surlignés en rouge, signe −)
 * et après (passages ajoutés en vert, signe +). Champ inchangé : valeur atténuée, sans signe.
 */
@Component({
  selector: 'app-diff-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './diff-viewer.html',
  styleUrls: ['./diff-viewer.css', './diff-viewer-values.css'],
  host: { '[class.is-same]': '!field().changed' },
})
export class DiffViewer {
  readonly field = input.required<DiffField>();
  readonly beforeLabel = input('Avant');
  readonly afterLabel = input('Après');

  protected readonly size = formatSize;

  protected isEmpty(side: DiffSide): boolean {
    if (side.type === 'text') return side.tokens.length === 0;
    if (side.type === 'list') return side.items.length === 0;
    return !side.file;
  }

  protected ext(name: string): string {
    const m = /\.([a-z0-9]{1,5})$/i.exec(name);
    return m ? m[1].toUpperCase() : 'FICHIER';
  }
}
