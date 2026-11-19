import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon, IconName } from '../../../shared/icon/icon';

export type ActivityTone = 'success' | 'info' | 'teal' | 'warning' | 'danger' | 'neutral';

export interface ActivityItem {
  key: string;
  icon: IconName;
  label: string;
  author: string;
  date: string;
  kind: string;
  tone: ActivityTone;
}

const RELATIVE = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

export function relativeDate(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const minutes = Math.round((t - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return RELATIVE.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return RELATIVE.format(hours, 'hour');
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) return RELATIVE.format(days, 'day');
  return DAY.format(new Date(t));
}

@Component({
  selector: 'app-activity-feed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './activity-feed.html',
  styleUrl: './activity-feed.css',
})
export class ActivityFeed {
  readonly heading = input('Activité récente');
  readonly items = input<ActivityItem[] | null>(null);
  readonly note = input('');
  readonly moreLink = input<string | null>(null);
  readonly emptyText = input('Aucune activité récente.');

  protected readonly relative = relativeDate;
}
