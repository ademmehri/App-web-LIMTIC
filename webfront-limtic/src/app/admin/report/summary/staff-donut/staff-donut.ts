import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { ReportSummary, SummaryKey } from '../../../../models/report.model';
import { DonutCard } from '../../../widgets/donut-card/donut-card';
import { ChartTone, DonutSlice } from '../../../widgets/chart.types';

/** Ordre et teintes fixes : une catégorie garde sa couleur d'une année à l'autre. */
const SLICES: { key: SummaryKey; label: string; tone: ChartTone }[] = [
  { key: 'corpsA', label: 'Corps A', tone: '1' },
  { key: 'corpsB', label: 'Corps B', tone: '2' },
  { key: 'doctorants', label: 'Doctorants', tone: '3' },
  { key: 'cadres', label: 'Cadres', tone: '4' },
  { key: 'masteriens', label: 'Mastère', tone: 'other' },
];

/** « Répartition des effectifs » : anneau segmenté (I-1 à I-5), année en cours ou précédente. */
@Component({
  selector: 'app-staff-donut',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DonutCard],
  template: `
    <app-donut-card heading="Répartition des effectifs" [subtitle]="subtitle()" [slices]="slices()" [loading]="summary() === null" caption="membres"
                    [emptyText]="emptyText()">
      @if (summary()?.precedent) {
        <div actions class="bo-segmented" role="group" aria-label="Année affichée">
          <button type="button" [attr.aria-pressed]="shown() === year()" (click)="pick.set(year())">{{ year() }}</button>
          <button type="button" [attr.aria-pressed]="shown() === year() - 1" (click)="pick.set(year() - 1)">{{ year() - 1 }}</button>
        </div>
      }
    </app-donut-card>
  `,
  styles: `:host { display: block; } app-donut-card { height: 100%; }`,
})
export class StaffDonut {
  readonly summary = input<ReportSummary | null>(null);
  readonly year = input.required<number>();

  protected readonly pick = signal<number | null>(null);
  protected readonly shown = computed(() => (this.summary()?.precedent ? this.pick() ?? this.year() : this.year()));
  private readonly values = computed(() => {
    const s = this.summary();
    return s ? (this.shown() === this.year() ? s.valeurs : s.precedent) : null;
  });
  private readonly missing = computed(() => SLICES.some(x => this.values()?.[x.key] === null));

  protected readonly slices = computed<DonutSlice[]>(() => {
    const v = this.values();
    if (!v || this.missing()) return [];
    return SLICES.map(x => ({ key: x.key, label: x.label, value: v[x.key] ?? 0, tone: x.tone })).filter(x => x.value > 0);
  });
  protected readonly subtitle = computed(() => `Membres comptés au 31/12/${this.shown()}, lignes I-1 à I-5.`);
  protected readonly emptyText = computed(() => (this.missing() ? 'Une partie des effectifs n’est pas disponible : répartition non calculée.' : 'Aucun membre validé pour le moment.'));
}
