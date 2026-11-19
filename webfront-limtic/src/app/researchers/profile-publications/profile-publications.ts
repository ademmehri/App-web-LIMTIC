import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { PublicationType, ResearcherPublication } from '../../models/researcher.model';
import { Icon } from '../../shared/icon/icon';
import { ExportMenu } from '../../shared/export-menu/export-menu';
import { PublicationExportService } from '../../services/publication-export.service';
import { ExportFormat } from '../../publications/publication-export';
import {
  NO_AXIS, PubSort, SORTS, SORT_LABELS, availableSorts, compareText, effectiveSort, groupConsecutive, groupedBy, typeRank,
} from '../../publications/publication-sort';
import { PublicationCard } from '../publication-card/publication-card';
import { Loadable, dataOr } from '../loadable';
import { PUBLICATION_TYPES, normalize, plural, publicationTypeLabel, yearOf } from '../researcher-labels';

const PAGE_SIZE = 10;

/** Onglet « Publications » d'un profil (chercheur, doctorant, mastérien). Le tri est porté par l'URL (`tri=`). */
@Component({
  selector: 'app-profile-publications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, PublicationCard, ExportMenu],
  templateUrl: './profile-publications.html',
  styleUrl: './profile-publications.css',
})
export class ProfilePublications {
  readonly state = input.required<Loadable<ResearcherPublication[]>>();
  readonly slug = input.required<string>();
  /** Fin de la phrase d'état vide : « … pour ce chercheur ». */
  readonly subject = input('ce chercheur');
  readonly retry = output<void>();

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly exporter = inject(PublicationExportService);

  protected readonly types = PUBLICATION_TYPES;
  protected readonly sortLabels = SORT_LABELS;
  protected readonly query = signal('');
  protected readonly type = signal<PublicationType | ''>('');
  protected readonly year = signal<number | null>(null);
  protected readonly exporting = signal(false);

  private readonly requestedSort = toSignal(
    this.route.queryParamMap.pipe(map(p => {
      const t = p.get('tri');
      return SORTS.includes(t as PubSort) ? (t as PubSort) : 'recent';
    })),
    { initialValue: 'recent' as PubSort },
  );

  private readonly all = computed(() => dataOr(this.state(), [] as ResearcherPublication[]));
  private readonly words = computed(() => normalize(this.query().trim()).split(/\s+/).filter(Boolean));
  private readonly hasAxes = computed(() => this.all().some(p => p.axes?.length));
  protected readonly sorts = computed(() => availableSorts(this.words().length > 0, this.hasAxes()));
  protected readonly sort = computed(() => effectiveSort(this.requestedSort(), this.words().length > 0, this.hasAxes()));

  /** Types réellement présents, pour ne pas proposer de filtre vide. */
  protected readonly availableTypes = computed(() =>
    this.types.filter(t => this.all().some(p => p.type === t.code)));
  protected readonly years = computed(() =>
    [...new Set(this.all().map(p => yearOf(p.date)))].sort((a, b) => b - a));

  protected readonly filtered = computed(() => {
    const words = this.words();
    const type = this.type();
    const year = this.year();
    const list = this.all().filter(p => {
      if (type && p.type !== type) return false;
      if (year && yearOf(p.date) !== year) return false;
      if (!words.length) return true;
      return words.every(w => haystack(p).includes(w));
    });
    const recent = (a: ResearcherPublication, b: ResearcherPublication) => b.date.localeCompare(a.date);
    const compare: Record<PubSort, (a: ResearcherPublication, b: ResearcherPublication) => number> = {
      pertinence: (a, b) => score(b, words) - score(a, words) || recent(a, b),
      recent,
      ancien: (a, b) => a.date.localeCompare(b.date),
      type: (a, b) => typeRank(a.type) - typeRank(b.type) || recent(a, b),
      auteur: (a, b) => compareText(a.auteurs[0]?.nom, b.auteurs[0]?.nom) || recent(a, b),
      axe: (a, b) => compareText(a.axes?.[0]?.nom, b.axes?.[0]?.nom) || recent(a, b),
    };
    return list.sort(compare[this.sort()]);
  });

  /** « Afficher plus » : revient à 10 à chaque changement de filtre ou de tri. */
  protected readonly visible = linkedSignal(() => {
    this.filtered();
    return PAGE_SIZE;
  });

  /** Groupes : par année (tri chronologique), par type ou par axe ; aucun sinon. */
  protected readonly groups = computed(() => {
    const items = this.filtered().slice(0, this.visible());
    const by = groupedBy(this.sort());
    if (!by) return [{ key: 'all', label: '', items }];
    return groupConsecutive(items, p => {
      if (by === 'annee') return { key: String(yearOf(p.date)), label: String(yearOf(p.date)) };
      if (by === 'type') return { key: p.type, label: publicationTypeLabel(p.type) };
      const a = p.axes?.[0];
      return a ? { key: a.slug, label: a.nom } : { key: '', label: NO_AXIS };
    });
  });

  protected readonly remaining = computed(() => Math.max(0, this.filtered().length - this.visible()));
  protected readonly countLabel = computed(() => plural(this.filtered().length, 'publication', 'publications'));
  protected readonly hasFilters = computed(() =>
    !!this.query().trim() || !!this.type() || this.year() !== null);

  protected setSort(tri: PubSort): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tri: tri === 'recent' ? null : tri },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected showMore(): void {
    this.visible.update(n => n + PAGE_SIZE);
  }

  protected toggleYear(y: number): void {
    this.year.update(current => (current === y ? null : y));
  }

  protected resetFilters(): void {
    this.query.set('');
    this.type.set('');
    this.year.set(null);
  }

  /** Export de toute la liste filtrée (pas seulement des publications affichées). */
  protected exportList(format: ExportFormat): void {
    if (this.exporting() || !this.filtered().length) return;
    this.exporting.set(true);
    this.exporter.exportResearcher(this.filtered(), format).subscribe({ complete: () => this.exporting.set(false) });
  }
}

function haystack(p: ResearcherPublication): string {
  return normalize([p.titre, p.venue ?? '', ...p.motsCles, ...p.auteurs.map(a => a.nom)].join(' '));
}

/** Pertinence locale : un mot trouvé dans le titre compte plus qu'ailleurs. */
function score(p: ResearcherPublication, words: string[]): number {
  const title = normalize(p.titre);
  const keywords = normalize(p.motsCles.join(' '));
  return words.reduce((s, w) => s + (title.includes(w) ? 3 : 0) + (keywords.includes(w) ? 2 : 0) + 1, 0);
}
