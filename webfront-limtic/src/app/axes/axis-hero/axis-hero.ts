import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { AxisDetail } from '../../models/axis.model';
import { AxisImage } from '../axis-image/axis-image';
import { countLabel, gradeLabel, leadName, leadRole, membersOf } from '../axis-labels';

const VISIBLE_AVATARS = 5;

/** En-tête d'un axe : nom, image, cartes flottantes (responsable, chiffres) et membres. */
@Component({
  selector: 'app-axis-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar, AxisImage],
  templateUrl: './axis-hero.html',
  styleUrl: './axis-hero.css',
})
export class AxisHero {
  readonly axis = input.required<AxisDetail>();

  protected readonly leadName = leadName;
  protected readonly gradeLabel = gradeLabel;
  protected readonly role = computed(() => leadRole(this.axis().responsables));
  protected readonly total = computed(() => membersOf(this.axis().compteurs));
  protected readonly membersLabel = computed(() => countLabel(this.total(), 'membre', 'membres'));
  protected readonly avatars = computed(() => this.axis().apercuMembres.slice(0, VISIBLE_AVATARS));
  protected readonly more = computed(() => Math.max(0, this.total() - this.avatars().length));
  protected readonly figures = computed(() => {
    const c = this.axis().compteurs;
    return [
      { label: this.total() > 1 ? 'Membres' : 'Membre', value: this.total() },
      c.publications == null ? null : { label: c.publications > 1 ? 'Publications' : 'Publication', value: c.publications },
      c.projets == null ? null : { label: c.projets > 1 ? 'Projets' : 'Projet', value: c.projets },
    ].filter((f): f is { label: string; value: number } => f !== null);
  });
}
