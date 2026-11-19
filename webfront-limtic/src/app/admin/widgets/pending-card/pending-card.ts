import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon, IconName } from '../../../shared/icon/icon';
import { relativeDate } from '../activity-feed/activity-feed';

export interface PendingRow {
  key: string;
  icon: IconName;
  title: string;
  kind: string;
  by: string;
  date: string;
  link: string;
  query: Record<string, string> | null;
}

/** Éléments en attente de validation, avec « Voir » et (pour l'administration) « Valider ». */
@Component({
  selector: 'app-pending-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './pending-card.html',
  styleUrls: ['./pending-card.css'],
})
export class PendingCard {
  readonly heading = input('À valider');
  readonly rows = input<PendingRow[] | null>(null);
  readonly canValidate = input(false);
  readonly busy = input<ReadonlySet<string>>(new Set());
  readonly moreLink = input<string | null>(null);
  readonly moreQuery = input<Record<string, string> | null>(null);
  readonly emptyText = input('Tout est à jour : rien n’attend de validation.');
  readonly limit = input(5);

  readonly validate = output<PendingRow>();

  protected readonly relative = relativeDate;
}
