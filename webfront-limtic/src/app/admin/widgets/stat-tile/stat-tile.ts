import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon, IconName } from '../../../shared/icon/icon';

const NUMBER = new Intl.NumberFormat('fr-FR');

/** Tuile d'indicateur. `value` à `null` : donnée indisponible ; `undefined` : chargement. */
@Component({
  selector: 'app-stat-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './stat-tile.html',
  styleUrl: './stat-tile.css',
})
export class StatTile {
  readonly label = input.required<string>();
  readonly icon = input.required<IconName>();
  readonly value = input<number | null | undefined>(undefined);
  readonly hint = input<string>('');

  protected readonly formatted = computed(() => {
    const v = this.value();
    return typeof v === 'number' ? NUMBER.format(v) : '';
  });
}
