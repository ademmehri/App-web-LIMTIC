import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearchProject } from '../../models/project.model';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { fullName, memberLink, team } from '../project-utils';

interface Row {
  key: string;
  prenom: string;
  nom: string;
  photoUrl: string | null;
  link: string[] | null;
  role: string;
  etablissement: string;
  internal: boolean;
}

/** « Équipe et collaborateurs » : membres du LIMTIC (liens vers leur page) puis participants externes. Aucun e-mail. */
@Component({
  selector: 'app-project-team-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ResearcherAvatar],
  template: `
    <div class="wrap">
      <table class="table">
        <caption class="visually-hidden">Équipe et collaborateurs du projet</caption>
        <thead><tr><th scope="col">Nom</th><th scope="col">Rôle dans le projet</th><th scope="col">Établissement</th></tr></thead>
        <tbody>
          @for (r of rows(); track r.key) {
            <tr>
              <th scope="row">
                <span class="person">
                  <app-researcher-avatar [prenom]="r.prenom" [nom]="r.nom" [photoUrl]="r.photoUrl" [size]="32" [tone]="r.internal ? 'soft' : 'muted'" />
                  @if (r.link) { <a class="person__name" [routerLink]="r.link">{{ r.prenom }} {{ r.nom }}</a> }
                  @else { <span class="person__name">{{ r.prenom }} {{ r.nom }}</span> }
                </span>
              </th>
              <td data-label="Rôle">{{ r.role }}</td>
              <td data-label="Établissement">
                @if (r.internal) { <span class="lab">LIMTIC</span> } @else { {{ r.etablissement }} }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styleUrl: './project-team-table.css',
})
export class ProjectTeamTable {
  readonly project = input.required<ResearchProject>();

  protected readonly rows = computed<Row[]>(() => {
    const p = this.project();
    const coord = p.coordinateur ? fullName(p.coordinateur) : null;
    const internal = team(p).map(m => ({
      key: `i-${fullName(m)}`, prenom: m.prenom, nom: m.nom, photoUrl: m.photoUrl, link: memberLink(m),
      role: m.role ?? (fullName(m) === coord ? 'Coordination' : m.type === 'DOCTORANT' ? 'Doctorant' : 'Membre'),
      etablissement: 'LIMTIC', internal: true,
    }));
    const external = p.participantsExternes.map((x, i) => {
      const [prenom, ...rest] = x.nom.split(' ');
      return {
        key: `e-${i}`, prenom, nom: rest.join(' '), photoUrl: null, link: null,
        role: x.role ?? 'Partenaire', etablissement: x.etablissement ?? '—', internal: false,
      };
    });
    return [...internal, ...external];
  });
}
