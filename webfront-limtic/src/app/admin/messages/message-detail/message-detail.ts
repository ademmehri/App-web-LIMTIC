import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { ContactMessage } from '../../../models/event.model';
import { Icon } from '../../../shared/icon/icon';
import { Avatar } from '../../ui/avatar/avatar';
import { InternalNote } from '../internal-note/internal-note';
import { fullDate, messageTitle, subjectLabel } from '../message-format';

/**
 * Message ouvert : expéditeur, date, texte brut (jamais interprété comme du HTML),
 * informations, actions et note interne.
 */
@Component({
  selector: 'app-message-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, InternalNote],
  templateUrl: './message-detail.html',
  styleUrls: ['./message-detail.css', './message-detail-actions.css'],
})
export class MessageDetail {
  readonly message = input.required<ContactMessage>();
  /** Nom de l'axe concerné (le message ne porte que son identifiant). */
  readonly axis = input<string | null>(null);
  readonly busy = input(false);
  readonly noteBusy = input(false);

  readonly reply = output<void>();
  readonly toggleRead = output<void>();
  readonly toggleDone = output<void>();
  readonly toggleArchive = output<void>();
  readonly remove = output<void>();
  readonly copy = output<void>();
  readonly saveNote = output<string>();
  readonly back = output<void>();

  protected readonly title = computed(() => messageTitle(this.message(), 220));
  protected readonly subject = computed(() => subjectLabel(this.message().objet));
  protected readonly date = computed(() => fullDate(this.message().recuLe));
}
