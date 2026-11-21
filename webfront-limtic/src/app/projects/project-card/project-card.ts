import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearchProject } from '../../models/project.model';
import { Icon } from '../../shared/icon/icon';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { ProjectStatusPill } from '../project-status/project-status';
import { programmeLogo } from '../funding';
import {
  TYPE_LABEL, countriesLabel, dateRange, elapsed, fullName, plainText, statusOf, tagsOf, team,
} from '../project-utils';

const MAX_FACES = 4;
const MAX_TAGS = 2;

/** Carte d'un projet (/projets, accueil des axes, « Autres projets »). Toute la carte mène à la page du projet. */
@Component({
  selector: 'app-project-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage, ResearcherAvatar, ProjectStatusPill],
  templateUrl: './project-card.html',
  styleUrls: ['./project-card.css', './project-card-foot.css'],
})
export class ProjectCard {
  readonly project = input.required<ResearchProject>();
  readonly now = input.required<Date>();
  readonly headingLevel = input<2 | 3>(3);

  protected readonly typeLabel = TYPE_LABEL;
  protected readonly fullName = fullName;
  protected readonly logoFailed = signal(false);

  protected readonly status = computed(() => statusOf(this.project(), this.now()));
  protected readonly logo = computed(() => programmeLogo(this.project().programme));
  protected readonly summary = computed(() => plainText(this.project().description));
  protected readonly dates = computed(() => dateRange(this.project()));
  protected readonly countries = computed(() => countriesLabel(this.project()));
  /** Durée écoulée : 100 % une fois la date de fin passée ; masquée avant le début ou sans date de fin. */
  protected readonly progress = computed(() => {
    const s = this.status();
    if (s === 'A_VENIR') return null;
    return elapsed(this.project(), this.now());
  });
  protected readonly faces = computed(() => team(this.project()));
  protected readonly visibleFaces = computed(() => this.faces().slice(0, MAX_FACES));
  protected readonly moreFaces = computed(() => Math.max(0, this.faces().length - MAX_FACES));
  protected readonly facesLabel = computed(() => this.faces().map(fullName).join(', '));
  protected readonly tags = computed(() => tagsOf(this.project()));
  protected readonly visibleTags = computed(() => this.tags().slice(0, MAX_TAGS));
  protected readonly moreTags = computed(() => Math.max(0, this.tags().length - MAX_TAGS));
}
