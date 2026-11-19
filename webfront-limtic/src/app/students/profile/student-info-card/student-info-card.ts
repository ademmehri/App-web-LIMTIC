import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ResearcherAvatar } from '../../../researchers/researcher-avatar/researcher-avatar';
import { formatDate } from '../../../researchers/researcher-labels';
import { StudentProfile } from '../../../models/student.model';
import { isDone, personName } from '../../student-labels';
import { profileSubtitle } from '../profile-labels';

/**
 * Carte « Informations ». N'affiche que des données académiques publiques :
 * jamais de date de naissance, d'adresse, de téléphone, d'e-mail personnel ni de CIN.
 */
@Component({
  selector: 'app-student-info-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ResearcherAvatar],
  host: { class: 'limtic-card', role: 'region', 'aria-labelledby': 'info-title' },
  template: `
    @let p = profile();
    <h2 class="visually-hidden" id="info-title">Informations</h2>
    <div class="who">
      <app-researcher-avatar tone="green" [prenom]="p.prenom" [nom]="p.nom" [photoUrl]="p.photoUrl" [size]="56" />
      <div class="who__text">
        <p class="who__name">{{ name() }}</p>
        <p class="who__sub">{{ subtitle() }}</p>
      </div>
    </div>
    <dl class="facts">
      <div class="fact">
        <dt><app-icon name="building" [size]="16" /><span class="visually-hidden">Établissement</span></dt>
        <dd>{{ p.etablissement }}</dd>
      </div>
      @if (p.axe) {
        <div class="fact">
          <dt><app-icon name="layers" [size]="16" /><span class="visually-hidden">Axe de recherche</span></dt>
          <dd>{{ p.axe.nom }}</dd>
        </div>
      }
      <div class="fact">
        <dt><app-icon name="calendar" [size]="16" /><span class="visually-hidden">Date d’inscription</span></dt>
        <dd>Inscription le {{ formatDate(p.dateInscription) }}</dd>
      </div>
      @if (defense(); as d) {
        <div class="fact">
          <dt><app-icon name="award" [size]="16" /><span class="visually-hidden">Soutenance</span></dt>
          <dd>{{ d }}</dd>
        </div>
      }
    </dl>
    @if (p.biographie) {
      <h3 class="bio__title">Présentation</h3>
      <p class="bio">{{ p.biographie }}</p>
    }
  `,
  styleUrl: './student-info-card.css',
})
export class StudentInfoCard {
  readonly profile = input.required<StudentProfile>();

  protected readonly formatDate = formatDate;
  protected readonly name = computed(() => personName(this.profile()));
  protected readonly subtitle = computed(() => profileSubtitle(this.profile()).split(' · ').slice(0, 2).join(' · '));
  /** Soutenance passée, ou prévue si une date a été fixée. */
  protected readonly defense = computed(() => {
    const p = this.profile();
    if (isDone(p) && p.dateSoutenance) return `Soutenance le ${formatDate(p.dateSoutenance)}`;
    return p.dateSoutenancePrevue ? `Soutenance prévue en ${formatDate(p.dateSoutenancePrevue.slice(0, 7))}` : null;
  });
}
