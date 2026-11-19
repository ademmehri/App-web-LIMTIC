import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PublicationResponse } from '../../models/publication.model';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { gradeLabel } from '../../researchers/researcher-labels';
import { Loadable } from '../../researchers/loadable';
import { SearchHit, SearchResult, TYPE_LABELS } from '../../services/publication-search.service';
import { PublicationExportService } from '../../services/publication-export.service';
import { ExportMenu } from '../../shared/export-menu/export-menu';
import { ExportFormat } from '../publication-export';
import { NO_AXIS, NO_TYPE, PubSort, SORT_LABELS, availableSorts, effectiveSort, groupConsecutive, groupedBy } from '../publication-sort';
import { AuthorIndex } from '../author-match';
import { PublicationResultCard } from '../publication-result-card/publication-result-card';
import { MODE_OPTIONS, SearchMode, SearchState, TYPE_OPTIONS, yearRange } from '../search-state';
import { queryTerms } from '../text-utils';

export const PAGE_SIZE = 10;

@Component({
  selector: 'app-search-results',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar, PublicationResultCard, ExportMenu],
  templateUrl: './search-results.html',
  styleUrls: ['./search-results.css', './search-results-states.css'],
})
export class SearchResults {
  readonly state = input.required<SearchState>();
  readonly result = input.required<Loadable<SearchResult>>();
  readonly authors = input<AuthorIndex | null>(null);
  readonly filterCount = input(0);
  /** Mot proche connu, proposé quand la recherche ne donne rien. */
  readonly spelling = input<string | null>(null);

  readonly changed = output<Partial<SearchState>>();
  readonly openFilters = output<void>();
  readonly resetFilters = output<void>();
  readonly cite = output<PublicationResponse>();
  readonly similar = output<PublicationResponse>();
  readonly retry = output<void>();

  private readonly exporter = inject(PublicationExportService);

  protected readonly modes = MODE_OPTIONS;
  protected readonly sortLabels = SORT_LABELS;
  protected readonly exporting = signal(false);
  protected readonly exportError = signal(false);
  protected readonly skeletons = [0, 1, 2, 3];
  protected readonly gradeLabel = gradeLabel;

  protected readonly terms = computed(() => queryTerms(this.state().q));
  protected readonly data = computed(() => {
    const r = this.result();
    return r.status === 'ok' ? r.data : null;
  });
  protected readonly total = computed(() => this.data()?.hits.length ?? 0);
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));
  protected readonly page = computed(() => Math.min(this.state().page, this.pageCount()));
  protected readonly pageHits = computed(() => {
    const start = (this.page() - 1) * PAGE_SIZE;
    return (this.data()?.hits ?? []).slice(start, start + PAGE_SIZE).map((hit, i) => ({ hit, rank: start + i + 1 }));
  });

  private readonly hasAxes = computed(() => (this.data()?.hits ?? []).some(h => h.pub.axes?.length));
  protected readonly sorts = computed(() => availableSorts(!!this.state().q.trim(), this.hasAxes()));
  protected readonly sort = computed<PubSort>(() => effectiveSort(this.state().tri, !!this.state().q.trim(), this.hasAxes()));

  /** Intertitres quand la liste est triée par type ou par axe (groupes consécutifs de la page). */
  protected readonly groups = computed(() => {
    const by = groupedBy(this.sort());
    const items = this.pageHits();
    if (by !== 'type' && by !== 'axe') return [{ key: 'all', label: '', items }];
    return groupConsecutive(items, ({ hit }) => groupOf(hit, by));
  });

  /** Pages affichées : 1 … 4 5 [6] 7 8 … 12 */
  protected readonly pages = computed<(number | null)[]>(() => {
    const n = this.pageCount();
    const cur = this.page();
    const set = new Set([1, n, cur - 1, cur, cur + 1].filter(p => p >= 1 && p <= n));
    if (cur <= 3) [2, 3, 4].forEach(p => p <= n && set.add(p));
    if (cur >= n - 2) [n - 1, n - 2, n - 3].forEach(p => p >= 1 && set.add(p));
    const sorted = [...set].sort((a, b) => a - b);
    const out: (number | null)[] = [];
    sorted.forEach((p, i) => {
      if (i && p - sorted[i - 1] > 1) out.push(null);
      out.push(p);
    });
    return out;
  });

  protected readonly heading = computed(() => {
    const s = this.state();
    if (s.q.trim()) return null;
    const type = !s.type ? null : TYPE_OPTIONS.find(t => t.value === s.type)?.label
      ?? (s.type === 'CONFERENCE' ? 'Conférences' : null);
    const { from, to } = yearRange(s.annee);
    const period = from && !to ? ` depuis ${from}` : from && to ? ` de ${from} à ${to}` : '';
    if (!type && !period) return 'Toutes les publications';
    return `${type ?? 'Publications'}${period}`;
  });

  protected readonly countLabel = computed(() => {
    const d = this.data();
    if (!d) return '';
    const n = d.hits.length;
    const seconds = (d.durationMs / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${n.toLocaleString('fr-FR')} résultat${n > 1 ? 's' : ''} (${seconds} s)`;
  });

  protected readonly researchers = computed(() =>
    this.page() === 1 ? this.authors()?.matching(this.terms(), 3) ?? [] : []);

  protected setSort(tri: PubSort): void {
    this.changed.emit({ tri, page: 1 });
  }

  /** Export de toute la liste filtrée, pas seulement de la page affichée. */
  protected exportList(format: ExportFormat): void {
    const hits = this.data()?.hits ?? [];
    if (!hits.length || this.exporting()) return;
    this.exporting.set(true);
    this.exportError.set(false);
    this.exporter.exportSearch(this.state(), hits.map(h => h.pub), format).subscribe({
      next: () => this.exporting.set(false),
      error: () => { this.exporting.set(false); this.exportError.set(true); },
    });
  }

  protected goTo(page: number): void {
    this.changed.emit({ page });
  }

  protected setMode(mode: SearchMode): void {
    this.changed.emit({ mode, page: 1 });
  }
}

function groupOf(hit: SearchHit, by: 'type' | 'axe'): { key: string; label: string } {
  if (by === 'type') {
    const t = hit.pub.type;
    return t ? { key: t, label: TYPE_LABELS[t] ?? t } : { key: '', label: NO_TYPE };
  }
  const a = hit.pub.axes?.[0];
  return a ? { key: String(a.id), label: a.nom } : { key: '', label: NO_AXIS };
}
