import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { Icon, IconName } from '../../../../shared/icon/icon';
import { ReportRecord } from '../../../../models/report.model';
import { RECORD_STATE_LABEL } from '../../../../report/campaign-rules';
import { SECTION_CONFIG } from '../../../../report/report-sections.config';
import { Avatar } from '../../../ui/avatar/avatar';
import { dateTime, shortDay } from '../../report-format';

type SortKey = 'intitule' | 'section' | 'auteur' | 'soumisLe' | 'piece' | 'etat';

export interface RowAbility {
  validate: boolean;
  reject: boolean;
  /** Ligne saisie par le compte connecté (validation impossible, sauf super-administrateur). */
  self: boolean;
}

const COLUMNS: { key: SortKey; label: string; icon: IconName }[] = [
  { key: 'intitule', label: 'Intitulé', icon: 'file' },
  { key: 'section', label: 'Rubrique', icon: 'layers' },
  { key: 'auteur', label: 'Saisi par', icon: 'user' },
  { key: 'soumisLe', label: 'Soumis le', icon: 'calendar' },
  { key: 'piece', label: 'Pièce jointe', icon: 'paperclip' },
  { key: 'etat', label: 'État / Action', icon: 'check' },
];
const PAGE = 25;
const ORDER = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'F13', 'F14', 'F15', 'F16', 'F17', 'F18'];

/**
 * Tableau de validation : en-têtes avec icône et tri, cases de sélection, pièce jointe, et pour chaque ligne
 * soumise un petit bouton « ✕ » (rejeter) et « Valider ». Les lignes traitées affichent leur état, avec
 * qui, quand et le motif en infobulle. Clic sur la ligne : panneau de détail.
 */
@Component({
  selector: 'app-validation-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar],
  templateUrl: './validation-table.html',
  styleUrls: ['./validation-table.css', './validation-table-actions.css'],
})
export class ValidationTable {
  readonly rows = input<ReportRecord[] | null>(null);
  readonly error = input(false);
  readonly ability = input.required<(r: ReportRecord) => RowAbility>();
  readonly selected = input<ReadonlySet<string>>(new Set());
  readonly busy = input(false);
  /** Ligne mise à jour à l'instant (transition douce). */
  readonly flash = input<string | null>(null);
  readonly activeId = input<string | null>(null);
  readonly emptyText = input('Aucune ligne à afficher.');

  readonly open = output<ReportRecord>();
  readonly validate = output<ReportRecord>();
  readonly reject = output<ReportRecord>();
  readonly toggle = output<{ id: string; on: boolean }>();
  readonly toggleAll = output<{ ids: string[]; on: boolean }>();

  protected readonly columns = COLUMNS;
  protected readonly stateLabel = RECORD_STATE_LABEL;
  protected readonly shortDay = shortDay;
  protected readonly dateTime = dateTime;
  protected readonly sort = signal<{ key: SortKey; desc: boolean }>({ key: 'soumisLe', desc: false });
  protected readonly limit = signal(PAGE);

  protected readonly sorted = computed(() => {
    const { key, desc } = this.sort();
    const val = (r: ReportRecord): string | number => {
      switch (key) {
        case 'section': return ORDER.indexOf(r.section);
        case 'soumisLe': return r.soumisLe ?? r.creeLe;
        case 'piece': return r.pieceJointe ? 0 : 1;
        case 'etat': return r.etat;
        default: return (r[key] ?? '').toString().toLowerCase();
      }
    };
    return [...(this.rows() ?? [])].sort((a, b) => {
      const x = val(a), y = val(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr');
      return desc ? -c : c;
    });
  });
  protected readonly visible = computed(() => this.sorted().slice(0, this.limit()));
  protected readonly selectableIds = computed(() => this.visible().filter(r => r.etat === 'SOUMIS').map(r => r.id));
  protected readonly allSelected = computed(() => this.selectableIds().length > 0 && this.selectableIds().every(id => this.selected().has(id)));

  protected sectionName(code: string): string {
    return SECTION_CONFIG.get(code as never)?.titreCourt ?? code;
  }

  protected setSort(key: SortKey): void {
    this.sort.update(s => ({ key, desc: s.key === key ? !s.desc : false }));
  }

  protected ariaSort(key: SortKey): string {
    const s = this.sort();
    return s.key === key ? (s.desc ? 'descending' : 'ascending') : 'none';
  }

  /** Infobulle d'une ligne traitée : qui, quand, motif. */
  protected decision(r: ReportRecord): string {
    if (r.etat === 'REJETE') return `Rejetée${r.motif ? ` : ${r.motif}` : ''}`;
    if (r.etat === 'VALIDE' || r.etat === 'VERROUILLE') return `Validée${r.validePar ? ` par ${r.validePar}` : ''}${r.valideLe ? `, le ${dateTime(r.valideLe)}` : ''}`;
    return '';
  }

  /** « la thèse de A. Trabelsi » pour les libellés des boutons. */
  protected subject(r: ReportRecord): string {
    return r.intitule;
  }

  protected rowClick(e: MouseEvent, r: ReportRecord): void {
    if ((e.target as HTMLElement).closest('button, a, input, label')) return;
    this.open.emit(r);
  }

  protected more(): void {
    this.limit.update(l => l + PAGE);
  }
}
