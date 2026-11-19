import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { AxisNews as News } from '../../models/axis.model';
import { Partner } from '../../data/partners';
import { formatDate } from '../../researchers/researcher-labels';
import { PartnersStrip } from '../../partners-strip/partners-strip';
import { AxisImage } from '../axis-image/axis-image';

/** Trois dernières actualités (la première mise en avant) et partenaires liés à l'axe. */
@Component({
  selector: 'app-axis-news',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, PartnersStrip, AxisImage],
  templateUrl: './axis-news.html',
  styleUrl: './axis-news.css',
  host: { role: 'region', 'aria-labelledby': 'news-title' },
})
export class AxisNews {
  readonly news = input<News[]>([]);
  readonly partners = input<Partner[]>([]);

  protected readonly formatDate = formatDate;
  protected readonly items = computed(() => [...this.news()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3));

  protected isExternal(url: string): boolean {
    return /^https?:/.test(url);
  }
}
