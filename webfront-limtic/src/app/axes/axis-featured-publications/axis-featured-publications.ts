import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { AxisPhoto, AxisPublication } from '../../models/axis.model';
import { publicationTypeLabel, yearOf } from '../../researchers/researcher-labels';
import { AxisImage } from '../axis-image/axis-image';

const PAGE_SIZE = 4;
/** Classements qui font passer une publication récente « à la une ». */
const TOP_RANKS = new Set(['Q1', 'A*', 'A']);

/** Publication à la une (la mieux classée des plus récentes) et liste paginée des autres. */
@Component({
  selector: 'app-axis-featured-publications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage],
  templateUrl: './axis-featured-publications.html',
  styleUrl: './axis-featured-publications.css',
  host: { role: 'region', 'aria-labelledby': 'publications-title' },
})
export class AxisFeaturedPublications {
  readonly slug = input.required<string>();
  readonly publications = input.required<AxisPublication[]>();
  readonly image = input<AxisPhoto | null>(null);
  readonly total = input<number | null>(null);

  protected readonly yearOf = yearOf;
  protected readonly typeLabel = publicationTypeLabel;

  protected readonly featured = computed(() => {
    const list = this.publications();
    const recent = list.slice(0, 6);
    return recent.find(p => p.classement && TOP_RANKS.has(p.classement.niveau)) ?? list[0] ?? null;
  });
  private readonly others = computed(() => this.publications().filter(p => p !== this.featured()));
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.others().length / PAGE_SIZE)));
  protected readonly page = linkedSignal({ source: this.publications, computation: () => 0 });
  protected readonly visible = computed(() => this.others().slice(this.page() * PAGE_SIZE, (this.page() + 1) * PAGE_SIZE));
  protected readonly pages = computed(() => Array.from({ length: this.pageCount() }, (_, i) => i));
}
