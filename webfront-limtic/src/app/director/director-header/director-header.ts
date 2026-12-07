import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LabDirector } from '../../models/director.model';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { academicLinks } from '../../researchers/academic-links';
import { fullName, gradeLabel, honorific } from '../../researchers/researcher-labels';
import { CONTACT_LINK } from '../../data/site-links';

/** Bannière reprise du carrousel de l'accueil (src/assets/images/hero/). */
const BANNER = 'assets/images/hero/hero-1-reseau';

@Component({
  selector: 'app-director-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar],
  templateUrl: './director-header.html',
  styleUrl: './director-header.css',
})
export class DirectorHeader {
  readonly director = input.required<LabDirector>();
  protected readonly contact = CONTACT_LINK;

  protected readonly banner = { src: `${BANNER}-1280.webp`, srcset: `${BANNER}-1280.webp 1280w, ${BANNER}-1920.webp 1920w` };
  protected readonly r = computed(() => this.director().chercheur);
  protected readonly name = computed(() => {
    const h = honorific(this.r().grade);
    return `${h ? h + ' ' : ''}${fullName(this.r())}`;
  });
  protected readonly grade = computed(() => gradeLabel(this.r().grade));
  /** Photo du profil chercheur, sinon le portrait de la page Direction (cadré sur le visage). */
  protected readonly photo = computed(() => this.r().photoUrl ?? this.director().portraitUrl ?? null);
  protected readonly meta = computed(() => [this.grade(), this.r().etablissement].filter(Boolean).join(' · '));
  protected readonly links = computed(() =>
    academicLinks(this.r().liens, ['googleScholar', 'orcid', 'researchGate']));
  protected readonly mail = computed(() => this.r().liens.email ?? null);
}
