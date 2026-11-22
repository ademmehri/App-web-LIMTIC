import { ChangeDetectionStrategy, Component, computed, input, model, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ActivityWeek, CampaignStatus, RecordState, ReportRecord, SectionCode } from '../../../models/report.model';
import {
  BOARD_COLUMNS, CampaignRights, RECORD_STATE_LABEL, RecordMove, columnOf, moveTo, visibleTo,
} from '../../../report/campaign-rules';
import { SECTIONS, SECTION_BY_CODE } from '../../../report/report-sections';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { downloadBlob, toCsv } from '../../ui/csv';
import { CardAction, RecordCard } from '../record-card/record-card';
import { ProgressGauges } from '../progress-gauges/progress-gauges';
import { EntryActivityChart } from '../entry-activity-chart/entry-activity-chart';
import { plural, shortDay } from '../report-format';
import { InView } from './in-view';

type ColumnKey = (typeof BOARD_COLUMNS)[number]['key'];

export interface RecordMoveEvent {
  record: ReportRecord;
  move: RecordMove;
  motif: string | null;
}

const PAGE = 15;
const TARGET: Record<RecordMove, RecordState> = { submit: 'SOUMIS', validate: 'VALIDE', reject: 'BROUILLON' };
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Suivi des enregistrements en colonnes (Brouillon, Soumis, Validé, Verrouillé) : jauges, courbe hebdomadaire,
 * filtres, vue étendue ou condensée, export CSV, glisser-déposer avec alternative clavier et menu « ⋯ »,
 * validation en lot, rejet avec motif obligatoire. Les règles de déplacement sont celles de `moveTo`.
 */
@Component({
  selector: 'app-records-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ConfirmDialog, RecordCard, ProgressGauges, EntryActivityChart, InView],
  templateUrl: './records-board.html',
  styleUrls: ['./records-board.css', './records-board-columns.css', '../report-states.css'],
})
export class RecordsBoard {
  readonly records = input<ReportRecord[] | null>(null);
  readonly error = input(false);
  readonly year = input.required<number>();
  readonly status = input.required<CampaignStatus>();
  readonly readOnly = input(false);
  readonly rights = input.required<CampaignRights>();
  readonly busy = input(false);
  readonly sectionsDone = input<number | null>(null);
  readonly weeks = input<ActivityWeek[] | null>(null);
  readonly weeksError = input(false);
  readonly deadline = input<string | null>(null);

  /** Filtres partagés avec la barre « Enregistrements par état ». */
  readonly rubrique = model<SectionCode | ''>('');
  readonly etat = model<RecordState | null>(null);

  readonly move = output<RecordMoveEvent>();
  readonly bulkValidate = output<string[]>();
  readonly open = output<ReportRecord>();

  protected readonly sections = SECTIONS;
  protected readonly stateLabel = RECORD_STATE_LABEL;
  protected readonly plural = plural;
  protected readonly condensed = signal(false);
  protected readonly axe = signal('');
  protected readonly auteur = signal('');
  protected readonly mineOnly = signal(false);
  protected readonly query = signal('');
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  private readonly limits = signal<Partial<Record<ColumnKey, number>>>({});
  protected readonly dragging = signal<ReportRecord | null>(null);
  protected readonly over = signal<ColumnKey | null>(null);
  protected readonly grab = signal<{ record: ReportRecord; target: number } | null>(null);
  protected readonly live = signal('');
  protected readonly rejecting = signal<ReportRecord | null>(null);
  protected readonly motif = signal('');
  protected readonly motifError = signal(false);

  private readonly all = computed(() => (this.records() ?? []).filter(r => visibleTo(r, this.rights())));

  protected readonly axes = computed(() => [...new Set(this.all().map(r => r.axe).filter((a): a is string => !!a))].sort((a, b) => a.localeCompare(b, 'fr')));
  protected readonly authors = computed(() => [...new Set(this.all().map(r => r.auteur))].sort((a, b) => a.localeCompare(b, 'fr')));

  /** Lignes après les filtres, hors filtre d'état (jauges et colonnes). */
  private readonly filtered = computed(() => {
    const q = norm(this.query().trim());
    const rub = this.rubrique();
    return this.all().filter(r =>
      (!rub || r.section === rub) && (!this.axe() || r.axe === this.axe()) && (!this.auteur() || r.auteur === this.auteur())
      && (!this.mineOnly() || r.mienne) && (!q || norm(`${r.intitule} ${r.auteur} ${r.personne?.nom ?? ''} ${r.section}`).includes(q)));
  });

  protected readonly visible = computed(() => {
    const e = this.etat();
    return e ? this.filtered().filter(r => r.etat === e) : this.filtered();
  });

  protected readonly gauge = computed(() => {
    const list = this.filtered();
    const done = list.filter(r => r.etat === 'VALIDE' || r.etat === 'VERROUILLE').length;
    return { validated: this.records() ? done : null, total: this.records() ? list.length : null };
  });

  protected readonly columns = computed(() => {
    const e = this.etat();
    const keys = e ? [columnOf(e)] : BOARD_COLUMNS.map(c => c.key);
    return keys.map(key => {
      const items = this.visible().filter(r => columnOf(r.etat) === key)
        .sort((a, b) => (key === 'SOUMIS' ? (a.soumisLe ?? '').localeCompare(b.soumisLe ?? '') : (b.valideLe ?? b.soumisLe ?? b.creeLe).localeCompare(a.valideLe ?? a.soumisLe ?? a.creeLe)));
      const limit = this.limits()[key] ?? PAGE;
      return {
        key, label: e === 'REJETE' ? 'Rejeté' : BOARD_COLUMNS.find(c => c.key === key)!.label,
        items: items.slice(0, limit), total: items.length, more: Math.max(0, items.length - limit),
        selectable: key === 'SOUMIS' && this.canValidate(),
      };
    });
  });

  protected readonly canValidate = computed(() => this.rights().validate && !this.readOnly() && (this.status() === 'SAISIE' || this.status() === 'REVUE'));
  protected readonly filtersOn = computed(() => !!(this.rubrique() || this.axe() || this.auteur() || this.mineOnly() || this.query() || this.etat()));
  protected readonly selectedSubmitted = computed(() => this.all().filter(r => this.selected().has(r.id) && r.etat === 'SOUMIS'));

  protected movesOf(r: ReportRecord): RecordMove[] {
    const out: RecordMove[] = [];
    for (const target of ['SOUMIS', 'VALIDE', 'BROUILLON'] as RecordState[]) {
      const m = moveTo(r, target, this.rights(), this.status(), this.readOnly());
      if (m && !out.includes(m)) out.push(m);
    }
    return out;
  }

  protected allowed(r: ReportRecord | null, col: ColumnKey): RecordMove | null {
    return r ? moveTo(r, col, this.rights(), this.status(), this.readOnly()) : null;
  }

  // ── Glisser-déposer ────────────────────────────────────────────────
  protected onDragStart(r: ReportRecord): void {
    this.dragging.set(r);
    this.live.set(`${r.intitule} saisi. Déposez-le dans une colonne autorisée.`);
  }

  protected onDragEnd(): void {
    this.dragging.set(null);
    this.over.set(null);
  }

  protected onDragOver(e: DragEvent, col: ColumnKey): void {
    if (!this.allowed(this.dragging(), col)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    this.over.set(col);
  }

  protected onDrop(e: DragEvent, col: ColumnKey): void {
    e.preventDefault();
    const r = this.dragging();
    this.onDragEnd();
    const m = this.allowed(r, col);
    if (r && m) this.perform(r, m);
  }

  // ── Clavier : Espace pour saisir, flèches pour choisir la colonne, Entrée pour déposer ──
  protected onCardKey(e: KeyboardEvent, r: ReportRecord): void {
    const g = this.grab();
    const cols = BOARD_COLUMNS.map(c => c.key);
    if (!g) {
      if (e.key === ' ' && this.movesOf(r).length) {
        e.preventDefault();
        const from = cols.indexOf(columnOf(r.etat));
        this.grab.set({ record: r, target: from });
        this.live.set(`${r.intitule} saisi, colonne ${BOARD_COLUMNS[from].label}. Flèches gauche et droite pour choisir la colonne, Entrée pour déposer, Échap pour annuler.`);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.cardAction(r, 'open');
      }
      return;
    }
    if (g.record.id !== r.id) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const target = Math.min(cols.length - 1, Math.max(0, g.target + (e.key === 'ArrowRight' ? 1 : -1)));
      this.grab.set({ record: r, target });
      const ok = this.allowed(r, cols[target]);
      this.live.set(`Colonne ${BOARD_COLUMNS[target].label} : ${ok ? 'dépôt possible' : 'dépôt impossible'}.`);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const m = this.allowed(r, cols[g.target]);
      this.grab.set(null);
      if (m) this.perform(r, m);
      else this.live.set('Dépôt impossible dans cette colonne. Déplacement annulé.');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.grab.set(null);
      this.live.set('Déplacement annulé.');
    }
  }

  /** Colonne refusée pendant un déplacement (hors colonne d'origine). */
  protected isBlocked(col: ColumnKey): boolean {
    const r = this.dragging() ?? this.grab()?.record ?? null;
    return !!r && columnOf(r.etat) !== col && !this.allowed(r, col);
  }

  protected isTarget(col: ColumnKey): boolean {
    const g = this.grab();
    return (!!g && BOARD_COLUMNS[g.target].key === col) || this.over() === col;
  }

  protected cardAction(r: ReportRecord, a: CardAction): void {
    if (a === 'open') {
      this.open.emit(r);
      return;
    }
    this.perform(r, a);
  }

  private perform(r: ReportRecord, m: RecordMove): void {
    if (m === 'reject') {
      this.motif.set('');
      this.motifError.set(false);
      this.rejecting.set(r);
      return;
    }
    this.live.set(`${r.intitule} déplacé vers ${RECORD_STATE_LABEL[TARGET[m]]}.`);
    this.move.emit({ record: r, move: m, motif: null });
  }

  protected confirmReject(): void {
    const r = this.rejecting();
    if (!r) return;
    if (!this.motif().trim()) { this.motifError.set(true); return; }
    this.move.emit({ record: r, move: 'reject', motif: this.motif().trim() });
    this.live.set(`${r.intitule} rejeté et renvoyé en brouillon.`);
    this.rejecting.set(null);
  }

  // ── Sélection et lot ───────────────────────────────────────────────
  protected toggle(id: string, on: boolean): void {
    this.selected.update(s => {
      const next = new Set(s);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
  }

  protected toggleColumn(items: ReportRecord[], on: boolean): void {
    this.selected.set(on ? new Set(items.map(r => r.id)) : new Set());
  }

  protected validateSelection(): void {
    const ids = this.selectedSubmitted().map(r => r.id);
    if (!ids.length) return;
    this.bulkValidate.emit(ids);
    this.live.set(`${plural(ids.length, 'ligne envoyée', 'lignes envoyées')} pour validation.`);
    this.selected.set(new Set());
  }

  protected clearSelection(): void {
    this.selected.set(new Set());
  }

  protected showMore(col: ColumnKey): void {
    this.limits.update(l => ({ ...l, [col]: (l[col] ?? PAGE) + PAGE }));
  }

  protected resetFilters(): void {
    this.rubrique.set('');
    this.etat.set(null);
    this.axe.set('');
    this.auteur.set('');
    this.mineOnly.set(false);
    this.query.set('');
  }

  protected exportCsv(): void {
    const rows = this.visible().map(r => [
      r.section, SECTION_BY_CODE.get(r.section)?.nom, r.intitule, r.personne?.nom, r.axe, r.auteur, RECORD_STATE_LABEL[r.etat],
      shortDay(r.creeLe), shortDay(r.soumisLe), shortDay(r.valideLe), r.motif,
    ]);
    const blob = toCsv(['Rubrique', 'Intitulé de la rubrique', 'Enregistrement', 'Personne concernée', 'Axe', 'Auteur de la saisie', 'État', 'Saisi le', 'Soumis le', 'Validé le', 'Motif du rejet'], rows);
    downloadBlob(blob, `rapport-${this.year()}-enregistrements.csv`);
  }

  protected setText(sig: { set(v: string): void }, e: Event): void {
    sig.set((e.target as HTMLInputElement | HTMLSelectElement).value);
  }

  protected setRubrique(e: Event): void {
    this.rubrique.set((e.target as HTMLSelectElement).value as SectionCode | '');
  }
}
