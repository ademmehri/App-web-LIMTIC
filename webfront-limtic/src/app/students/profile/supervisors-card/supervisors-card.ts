import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearcherAvatar } from '../../../researchers/researcher-avatar/researcher-avatar';
import { gradeLabel } from '../../../researchers/researcher-labels';
import { ProfileSupervisor } from '../../../models/student.model';
import { countLabel, personName } from '../../student-labels';
import { ROLE_LABEL } from '../profile-labels';

@Component({
  selector: 'app-supervisors-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ResearcherAvatar],
  host: { class: 'limtic-card', role: 'region', 'aria-labelledby': 'supervisors-title' },
  template: `
    <h2 class="limtic-card__title" id="supervisors-title">Encadrement</h2>
    <p class="limtic-card__sub">{{ countLabel(supervisors().length, 'encadrant', 'encadrants') }}</p>
    <ul class="people">
      @for (e of supervisors(); track e.slug ?? e.nom) {
        <li class="person" [class.person--link]="!!e.slug">
          <app-researcher-avatar class="person__photo" [prenom]="e.prenom" [nom]="e.nom" [photoUrl]="e.photoUrl" [size]="64" />
          <span class="person__text">
            @if (e.slug) {
              <a class="person__name" [routerLink]="['/chercheurs', e.slug]">{{ personName(e) }}</a>
            } @else {
              <span class="person__name">{{ personName(e) }}</span>
            }
            @if (e.grade) { <span class="person__grade">{{ gradeLabel(e.grade) }}</span> }
            <span class="person__role">{{ roleLabel[e.role] }}</span>
          </span>
        </li>
      }
    </ul>
  `,
  styleUrl: './supervisors-card.css',
})
export class SupervisorsCard {
  readonly supervisors = input.required<ProfileSupervisor[]>();
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly gradeLabel = gradeLabel;
  protected readonly personName = personName;
  protected readonly countLabel = countLabel;
}
