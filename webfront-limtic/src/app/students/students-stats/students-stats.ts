import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon, IconName } from '../../shared/icon/icon';
import { StudentFilterState } from '../student-filter-state';

export interface StatTile {
  id: string;
  label: string;
  /** `null` pendant le chargement. */
  value: number | null;
  icon: IconName;
  /** Filtres appliqués au clic. */
  filters: Partial<StudentFilterState>;
  active: boolean;
}

/** Indicateurs en tête de page ; chaque tuile applique le filtre correspondant. */
@Component({
  selector: 'app-students-stats',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <ul class="tiles">
      @for (t of tiles(); track t.id) {
        <li>
          <button type="button" class="tile" [attr.aria-pressed]="t.active" (click)="picked.emit(t.filters)">
            <span class="tile__icon"><app-icon [name]="t.icon" [size]="18" /></span>
            <span class="tile__label">{{ t.label }}</span>
            @if (t.value === null) {
              <span class="tile__value limtic-skeleton" aria-hidden="true"></span>
            } @else {
              <span class="tile__value">{{ t.value }}</span>
            }
          </button>
        </li>
      }
    </ul>
  `,
  styleUrl: './students-stats.css',
})
export class StudentsStats {
  readonly tiles = input.required<StatTile[]>();
  readonly picked = output<Partial<StudentFilterState>>();
}
