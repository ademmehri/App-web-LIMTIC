import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ResearchProject, WorkPackage } from '../../models/project.model';
import { ProjectStatusPill } from '../project-status/project-status';
import { elapsed, longDate, numericDate, statusOf, wpStatus } from '../project-utils';

/**
 * « Calendrier et avancement » : une carte par lot de travail, avec l'avancement saisi
 * dans l'administration et les livrables publics. Sans lot, la frise des dates du projet.
 */
@Component({
  selector: 'app-work-packages-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProjectStatusPill],
  templateUrl: './work-packages-panel.html',
  styleUrls: ['./work-packages-panel.css', './work-packages-frise.css'],
})
export class WorkPackagesPanel {
  readonly project = input.required<ResearchProject>();
  readonly now = input.required<Date>();

  protected readonly numericDate = numericDate;
  protected readonly longDate = longDate;
  protected readonly lots = computed(() => this.project().lots);
  protected readonly status = computed(() => statusOf(this.project(), this.now()));
  protected readonly elapsed = computed(() => elapsed(this.project(), this.now()));

  protected wpStatus(lot: WorkPackage) {
    return wpStatus(lot, this.now());
  }
}
