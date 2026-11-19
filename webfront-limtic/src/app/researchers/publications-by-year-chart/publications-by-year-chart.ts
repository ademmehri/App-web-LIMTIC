import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ResearcherPublication } from '../../models/researcher.model';
import { yearOf } from '../researcher-labels';

/** Nombre d'années affichées au maximum (les plus récentes). */
const MAX_YEARS = 12;

interface Bar {
  year: number;
  count: number;
  /** Hauteur relative, en % de la plus haute barre. */
  height: number;
}

/**
 * Histogramme sobre des publications par année, à la manière de Google Scholar.
 * Une seule série : pas de légende, le titre du bloc la nomme. Valeur exacte
 * au survol ou au focus, et tableau équivalent pour les lecteurs d'écran.
 */
@Component({
  selector: 'app-publications-by-year-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './publications-by-year-chart.html',
  styleUrl: './publications-by-year-chart.css',
})
export class PublicationsByYearChart {
  readonly publications = input<ResearcherPublication[]>([]);
  /** Années à compter (une entrée par élément) : remplace `publications` si fourni. */
  readonly values = input<number[] | null>(null);
  readonly noun = input<string[]>(['publication', 'publications']);
  readonly caption = input('Nombre de publications par année');
  readonly emptyText = input('Aucune publication référencée.');

  protected readonly bars = computed<Bar[]>(() => {
    const counts = new Map<number, number>();
    const years = this.values() ?? this.publications().map(p => yearOf(p.date));
    for (const y of years) counts.set(y, (counts.get(y) ?? 0) + 1);
    if (!counts.size) return [];
    const last = Math.max(...counts.keys());
    const first = Math.max(Math.min(...counts.keys()), last - MAX_YEARS + 1);
    const max = Math.max(...counts.values());
    const bars: Bar[] = [];
    for (let y = first; y <= last; y++) {
      const count = counts.get(y) ?? 0;
      bars.push({ year: y, count, height: (count / max) * 100 });
    }
    return bars;
  });

  protected readonly max = computed(() => Math.max(0, ...this.bars().map(b => b.count)));

  protected label(count: number): string {
    const [one, many] = this.noun();
    return `${count} ${count > 1 ? many : one}`;
  }

  /** On n'étiquette qu'une année sur deux quand l'axe est chargé. */
  protected showYear(index: number): boolean {
    const n = this.bars().length;
    return n <= 7 || (n - 1 - index) % 2 === 0;
  }
}
