import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { SectionProgress } from '../../../models/report.model';
import { pct } from '../../../report/report-sections';
import { DonutCard } from '../../widgets/donut-card/donut-card';
import { DonutSlice } from '../../widgets/chart.types';

/**
 * « Complétude globale » : lignes validées, à valider et en brouillon (rejets compris), toutes rubriques
 * confondues. La légende donne les valeurs exactes (équivalent textuel de l'anneau).
 */
@Component({
  selector: 'app-completion-donut',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DonutCard],
  template: `
    <app-donut-card heading="Complétude globale" [subtitle]="subtitle()" [slices]="slices()" [loading]="sections() === null && !error()"
                    [centerValue]="center()" caption="validé" [emptyText]="error() ? 'Complétude indisponible pour le moment.' : 'Aucune ligne saisie pour le moment.'" />
  `,
  styles: `:host { display: block; } app-donut-card { height: 100%; }`,
})
export class CompletionDonut {
  readonly sections = input<SectionProgress[] | null>(null);
  readonly error = input(false);

  private readonly totals = computed(() => {
    const list = this.sections() ?? [];
    const sum = (k: 'validees' | 'soumises' | 'brouillons' | 'rejetees') => list.reduce((n, s) => n + s[k], 0);
    return { validees: sum('validees'), soumises: sum('soumises'), brouillons: sum('brouillons') + sum('rejetees'), total: list.reduce((n, s) => n + s.total, 0) };
  });
  protected readonly slices = computed<DonutSlice[]>(() => {
    const t = this.totals();
    return [
      { key: 'v', label: 'Validées', value: t.validees, tone: '1' },
      { key: 's', label: 'À valider', value: t.soumises, tone: '4' },
      { key: 'b', label: 'Brouillons', value: t.brouillons, tone: 'other' },
    ].filter(s => s.value > 0) as DonutSlice[];
  });
  protected readonly center = computed(() => `${pct(this.totals().validees, this.totals().total)} %`);
  protected readonly subtitle = computed(() => {
    const t = this.totals().total;
    return t ? `${new Intl.NumberFormat('fr-FR').format(t)} lignes saisies ; brouillons et rejets regroupés.` : 'Lignes saisies, toutes rubriques confondues.';
  });
}
