import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { LabDirector } from '../../models/director.model';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { fullName } from '../../researchers/researcher-labels';

/**
 * Motif de pixels rappelant le logo LIMTIC (7 × 7 cases).
 * 0 = vide, 1 = vert vif, 2 = vert LIMTIC, 3 = bleu-vert.
 */
const PATTERN = [
  '0011200',
  '0122110',
  '1220001',
  '2100002',
  '1200013',
  '0110230',
  '0023100',
];

@Component({
  selector: 'app-director-quote',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResearcherAvatar],
  templateUrl: './director-quote.html',
  styleUrl: './director-quote.css',
})
export class DirectorQuote {
  readonly director = input.required<LabDirector>();

  protected readonly r = computed(() => this.director().chercheur);
  protected readonly name = computed(() => fullName(this.r()));
  protected readonly pixels = PATTERN.flatMap((row, y) =>
    [...row].map((v, x) => ({ key: `${x}-${y}`, tone: Number(v) })));
}
