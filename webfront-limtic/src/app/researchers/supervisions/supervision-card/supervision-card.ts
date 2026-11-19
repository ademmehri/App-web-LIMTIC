import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Supervision } from '../../../models/researcher.model';
import { Icon } from '../../../shared/icon/icon';
import { ResearcherAvatar } from '../../researcher-avatar/researcher-avatar';
import {
  ROLE_LABEL, TYPE_LABEL, deadlineOf, formatDateFr, fullName, progressOf, studentLink,
} from '../supervision-utils';

@Component({
  selector: 'app-supervision-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar],
  templateUrl: './supervision-card.html',
  styleUrls: ['./supervision-card.css', './supervision-card-tags.css'],
})
export class SupervisionCard {
  readonly supervision = input.required<Supervision>();
  readonly today = input.required<Date>();

  protected readonly expanded = signal(false);
  protected readonly s = computed(() => this.supervision());
  protected readonly name = computed(() => fullName(this.s().etudiant));
  protected readonly typeLabel = computed(() => TYPE_LABEL[this.s().type]);
  protected readonly studentLink = computed(() => studentLink(this.s()));
  protected readonly roleLabel = computed(() => ROLE_LABEL[this.s().role]);
  protected readonly progress = computed(() => progressOf(this.s(), this.today()));
  protected readonly deadline = computed(() => deadlineOf(this.s()));
  protected readonly defended = computed(() => {
    const d = this.s().dateSoutenance;
    return this.s().statut === 'SOUTENU' && d ? formatDateFr(d) : null;
  });
  /** Accord : une thèse est « soutenue », un mémoire de mastère « soutenu ». */
  protected readonly doneWord = computed(() => (this.s().type === 'THESE' ? 'Soutenue' : 'Soutenu'));
  protected readonly coNames = computed(() => this.s().coEncadrants.map(fullName).join(', '));
  /** « S. Ferchichi » ou « S. Ferchichi et 1 autre » */
  protected readonly coShort = computed(() => {
    const [first, ...rest] = this.s().coEncadrants;
    if (!first) return '';
    const short = `${first.prenom.charAt(0)}. ${first.nom}`;
    return rest.length ? `${short} et ${rest.length} autre${rest.length > 1 ? 's' : ''}` : short;
  });
  /** Le sujet n'est dépliable que s'il risque de dépasser deux lignes. */
  protected readonly longSubject = computed(() => this.s().sujet.length > 90);
}
