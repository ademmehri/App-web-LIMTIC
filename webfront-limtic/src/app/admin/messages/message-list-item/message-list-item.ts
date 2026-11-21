import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { ContactMessage } from '../../../models/event.model';
import { Icon } from '../../../shared/icon/icon';
import { Avatar } from '../../ui/avatar/avatar';
import { messagePreview, messageTitle, shortDate, subjectLabel } from '../message-format';

/** Carte d'un message dans la liste (élément `option` de la `listbox`). */
@Component({
  selector: 'app-message-list-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Avatar, Icon],
  template: `
    @let m = message();
    <span class="lead">
      <span class="avatar"><app-avatar [name]="m.nom" [size]="36" /></span>
      <span class="check" [class.is-on]="checked()" (click)="$event.stopPropagation(); toggle.emit()" aria-hidden="true">
        <app-icon name="check" [size]="13" />
      </span>
    </span>
    <span class="main">
      <span class="top">
        <span class="name">{{ m.nom }}</span>
        <time class="when" [attr.datetime]="m.recuLe">{{ when() }}</time>
      </span>
      <span class="title">
        @if (!m.lu) { <span class="dot" aria-hidden="true"></span> }
        {{ title() }}
      </span>
      <span class="preview">{{ preview() }}</span>
      <span class="tags">
        <span class="tag">{{ subject() }}</span>
        @if (m.traite) { <span class="tag tag--done">Traité</span> }
        @if (m.archive) { <span class="tag tag--muted">Archivé</span> }
      </span>
    </span>
    <span class="visually-hidden">
      {{ m.lu ? '' : 'Non lu. ' }}{{ checked() ? 'Sélectionné pour une action groupée.' : '' }}
    </span>
  `,
  styleUrls: ['./message-list-item.css', './message-list-item-tags.css'],
  host: {
    role: 'option',
    '[attr.id]': '"msg-" + message().id',
    '[attr.aria-selected]': 'opened()',
    '[class.is-open]': 'opened()',
    '[class.is-unread]': '!message().lu',
    '[class.is-checked]': 'checked()',
    '[class.has-selection]': 'selecting()',
  },
})
export class MessageListItem {
  readonly message = input.required<ContactMessage>();
  readonly opened = input(false);
  readonly checked = input(false);
  /** Une sélection est en cours : les cases restent visibles. */
  readonly selecting = input(false);

  readonly toggle = output<void>();

  protected readonly title = computed(() => messageTitle(this.message()));
  protected readonly preview = computed(() => messagePreview(this.message()));
  protected readonly subject = computed(() => subjectLabel(this.message().objet));
  protected readonly when = computed(() => shortDate(this.message().recuLe));
}
