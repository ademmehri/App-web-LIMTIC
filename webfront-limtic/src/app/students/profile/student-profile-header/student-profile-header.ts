import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { ResearcherAvatar } from '../../../researchers/researcher-avatar/researcher-avatar';
import { academicLinks } from '../../../researchers/academic-links';
import { AcademicLinks } from '../../../models/researcher.model';
import { StudentProfile, isDoctorant } from '../../../models/student.model';
import { MAIN_LINKS } from '../../../data/site-links';
import { isDone, personName } from '../../student-labels';
import { enrolledLabel, profileStatus, profileSubtitle } from '../profile-labels';

/** En-tête de la fiche : identité, sujet, repères chiffrés et profils académiques. */
@Component({
  selector: 'app-student-profile-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar],
  templateUrl: './student-profile-header.html',
  styleUrl: './student-profile-header.css',
})
export class StudentProfileHeader {
  readonly profile = input.required<StudentProfile>();

  protected readonly lab = MAIN_LINKS[0];
  protected readonly personName = personName;
  protected readonly name = computed(() => personName(this.profile()));
  protected readonly status = computed(() => profileStatus(this.profile()));
  protected readonly done = computed(() => isDone(this.profile()));
  protected readonly subtitle = computed(() => profileSubtitle(this.profile()));
  protected readonly enrolled = computed(() => enrolledLabel(this.profile()));
  protected readonly isThesis = computed(() => isDoctorant(this.profile()));
  protected readonly listQuery = computed(() => (this.isThesis() ? {} : { type: 'masteriens' }));
  protected readonly main = computed(() =>
    this.profile().encadrants.filter(e => e.role === 'DIRECTEUR' || e.role === 'ENCADRANT'));
  protected readonly links = computed(() =>
    academicLinks(this.profile().liens as AcademicLinks, ['googleScholar', 'orcid', 'linkedin']));

  /** Repères chiffrés, uniquement à partir des données reçues. */
  protected readonly figures = computed(() => {
    const p = this.profile();
    const second = isDoctorant(p)
      ? (isDone(p) && p.dateSoutenance
        ? { label: 'Soutenance', value: p.dateSoutenance.slice(0, 4) }
        : { label: 'Année de thèse', value: `${p.anneeThese}${p.anneeThese === 1 ? 're' : 'e'}` })
      : { label: 'Promotion', value: p.promotion };
    return [
      { label: p.nbPublications === 1 ? 'Publication' : 'Publications', value: p.nbPublications === null ? null : String(p.nbPublications) },
      second,
      { label: p.encadrants.length > 1 ? 'Encadrants' : 'Encadrant', value: String(p.encadrants.length) },
    ];
  });
}
