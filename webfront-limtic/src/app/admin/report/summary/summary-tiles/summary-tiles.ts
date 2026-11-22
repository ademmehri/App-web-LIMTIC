import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Icon, IconName } from '../../../../shared/icon/icon';
import { ReportSummary } from '../../../../models/report.model';
import { deltaOf, partTotal, widthClass } from '../../../../report/report-summary';
import { num } from '../../report-format';

interface Tile {
  key: string;
  label: string;
  hint: string;
  icon: IconName;
  tone: '1' | '2' | '3' | '4';
  cur: number | null;
  prev: number | null;
  target: string;
}

/**
 * Quatre tuiles du récapitulatif : effectifs, production, ouverture, thèses soutenues. Écart et mini-barre
 * « N-1 / N » seulement si le rapport précédent existe ; le bouton d'agrandissement mène à la ligne du tableau.
 */
@Component({
  selector: 'app-summary-tiles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './summary-tiles.html',
  styleUrls: ['./summary-tiles.css', '../../report-bars.css'],
})
export class SummaryTiles {
  readonly summary = input<ReportSummary | null>(null);
  readonly year = input.required<number>();

  readonly reveal = output<string>();

  protected readonly tiles = computed(() => {
    const s = this.summary();
    const v = s?.valeurs;
    const p = s?.precedent ?? null;
    const list: Tile[] = [
      { key: 'effectifs', label: 'Effectifs', hint: 'Membres, I-1 à I-5', icon: 'users', tone: '1', cur: partTotal(v, 'I'), prev: partTotal(p, 'I'), target: 'part-I' },
      { key: 'production', label: 'Production scientifique', hint: 'II-1 à II-8', icon: 'file', tone: '2', cur: partTotal(v, 'II'), prev: partTotal(p, 'II'), target: 'part-II' },
      { key: 'ouverture', label: 'Ouverture', hint: 'III-1 à III-3', icon: 'globe', tone: '3', cur: partTotal(v, 'III'), prev: partTotal(p, 'III'), target: 'part-III' },
      { key: 'theses', label: 'Thèses soutenues', hint: 'Ligne II-7', icon: 'cap', tone: '4', cur: v?.theses ?? null, prev: p?.theses ?? null, target: 'ligne-II-7' },
    ];
    return list.map(t => {
      const max = Math.max(t.cur ?? 0, t.prev ?? 0);
      return { ...t, value: num(t.cur), delta: p ? deltaOf(t.cur, t.prev) : null, wCur: widthClass(t.cur, max), wPrev: widthClass(t.prev, max), prevText: num(t.prev) };
    });
  });
  protected readonly loading = computed(() => this.summary() === null);
}
