import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { SectionCode, SectionProgress } from '../../../../models/report.model';
import { SECTION_CONFIG, SECTION_GROUPS } from '../../../../report/report-sections.config';
import { STATE_LABEL, isDone, stateOf } from '../../../../report/report-sections';
import { SectionNavItem } from '../section-nav-item/section-nav-item';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Menu des rubriques : recherche, filtre « Seulement mes rubriques », rubriques groupées (Structure,
 * Effectifs…), progression globale. En tablette : liste déroulante ; en mobile : page de liste.
 */
@Component({
  selector: 'app-sections-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, SectionNavItem],
  templateUrl: './sections-nav.html',
  styleUrls: ['./sections-nav.css', '../../report-bars.css'],
  host: { '[class.has-current]': '!!current()' },
})
export class SectionsNav {
  readonly sections = input<SectionProgress[] | null>(null);
  readonly year = input.required<number>();
  readonly current = input<SectionCode | null>(null);
  /** Filtre « Seulement mes rubriques » (l'équipe voit toutes les rubriques ; un chercheur, seulement les siennes). */
  readonly canFilterMine = input(false);
  readonly me = input('');
  /** Nombre total de rubriques (18), pour la progression. */
  readonly total = input(18);

  readonly pick = output<SectionCode>();

  protected readonly query = signal('');
  protected readonly mineOnly = signal(false);

  private readonly mine = (s: SectionProgress) => s.mesLignes > 0 || norm(s.responsable?.nom ?? '') === norm(this.me());

  protected readonly groups = computed(() => {
    const q = norm(this.query().trim());
    const list = (this.sections() ?? []).filter(s => {
      const c = SECTION_CONFIG.get(s.code)!;
      return (!q || norm(`${s.code} ${c.titre} ${c.titreCourt}`).includes(q)) && (!this.mineOnly() || this.mine(s));
    });
    return SECTION_GROUPS.map(g => ({
      ...g,
      items: list.filter(s => SECTION_CONFIG.get(s.code)!.groupe === g.key).map(s => {
        const c = SECTION_CONFIG.get(s.code)!;
        return { code: s.code, label: c.titreCourt, state: stateOf(s), sub: this.subOf(s), link: ['/admin/rapport', String(this.year()), 'formulaires', s.code] };
      }),
    })).filter(g => g.items.length);
  });

  protected readonly done = computed(() => (this.sections() ? this.sections()!.filter(isDone).length : null));
  protected readonly ratio = computed(() => (this.done() === null ? 0 : Math.round((this.done()! / this.total()) * 100)));
  protected readonly options = computed(() => (this.sections() ?? []).map(s => ({ code: s.code, label: `${s.code} · ${SECTION_CONFIG.get(s.code)!.titreCourt} — ${STATE_LABEL[stateOf(s)]}` })));

  private subOf(s: SectionProgress): string {
    const c = SECTION_CONFIG.get(s.code)!;
    if (s.neant) return 'Néant cette année';
    if (c.disposition === 'form') return c.source.kind === 'site' ? 'Lue dans les paramètres' : isDone(s) ? 'Formulaire validé' : 'Formulaire';
    if (!s.total) return 'Aucune ligne';
    return `${s.total} ${s.total > 1 ? 'lignes' : 'ligne'} · ${s.validees} ${s.validees > 1 ? 'validées' : 'validée'}`;
  }

  protected onSelect(e: Event): void {
    const v = (e.target as HTMLSelectElement).value as SectionCode;
    if (v) this.pick.emit(v);
  }
}
