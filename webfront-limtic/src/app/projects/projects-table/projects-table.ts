import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearchProject } from '../../models/project.model';
import { ProjectStatusPill } from '../project-status/project-status';
import { dateRange, fullName, statusOf } from '../project-utils';

/** Vue « Liste » de /projets : tableau sobre, une carte par projet sous 768 px. */
@Component({
  selector: 'app-projects-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ProjectStatusPill],
  template: `
    <table class="table">
      <caption class="visually-hidden">Projets de recherche</caption>
      <thead>
        <tr>
          <th scope="col">Projet</th>
          <th scope="col">Programme</th>
          <th scope="col">Coordination</th>
          <th scope="col">Période</th>
          <th scope="col">Statut</th>
          <th scope="col">Axe</th>
        </tr>
      </thead>
      <tbody>
        @for (p of projects(); track p.id) {
          <tr>
            <th scope="row" class="project">
              @if (p.acronyme) { <span class="project__acronym">{{ p.acronyme }}</span> }
              <a class="project__title" [routerLink]="['/projets', p.slug]">{{ p.titre }}</a>
            </th>
            <td data-label="Programme">{{ p.programme ?? '—' }}</td>
            <td data-label="Coordination">{{ p.coordinateur ? fullName(p.coordinateur) : '—' }}</td>
            <td data-label="Période" class="nowrap">{{ dateRange(p) }}</td>
            <td data-label="Statut"><app-project-status [status]="statusOf(p, now())" /></td>
            <td data-label="Axe">{{ p.axes[0]?.nom ?? '—' }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styleUrl: './projects-table.css',
})
export class ProjectsTable {
  readonly projects = input.required<ResearchProject[]>();
  readonly now = input.required<Date>();

  protected readonly fullName = fullName;
  protected readonly dateRange = dateRange;
  protected readonly statusOf = statusOf;
}
