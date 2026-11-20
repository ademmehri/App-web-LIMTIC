import { ChangeDetectionStrategy, Component, computed, input, model, output, signal } from '@angular/core';

import { DateFormat, ImportTarget } from '../../../models/import.model';
import { Icon } from '../../../shared/icon/icon';
import { FieldDef, TARGETS, importableFields } from '../../core/entity-fields';
import { detectDateFormat, displayValue, isRequired, missingRequired, retarget, rowValues } from '../import-mapping';
import { DATE_FORMATS, ImportTable, PREVIEW_ROWS } from '../import-state';

const PERSON_TYPES: ImportTarget[] = ['chercheurs', 'doctorants', 'masteriens', 'cadres'];

/** Étape 2 : associer les colonnes du fichier aux champs du site, aperçu, option de mise à jour. */
@Component({
  selector: 'app-column-mapping-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './column-mapping-step.html',
  styleUrls: ['../import-step.css', './column-mapping-step.css', './column-mapping-preview.css'],
})
export class ColumnMappingStep {
  readonly tables = model.required<ImportTable[]>();
  readonly updateExisting = model(false);
  /** Rapport d'activité : plusieurs feuilles, chacune associée à un type. */
  readonly report = input(false);

  readonly back = output<void>();
  readonly next = output<void>();

  protected readonly formats = DATE_FORMATS;
  protected readonly targets = Object.values(TARGETS);
  protected readonly active = signal(0);

  protected readonly table = computed(() => this.tables()[this.active()] ?? this.tables()[0]);
  protected readonly fields = computed<FieldDef[]>(() => (this.table()?.target ? importableFields(this.table().target!) : []));
  protected readonly missing = computed(() => missingRequired(this.table()).map(f => f.label).join(', '));
  protected readonly unused = computed(() => {
    const t = this.table();
    const used = new Set(Object.values(t.mapping).filter((c): c is number => c !== null));
    return t.headers.map((h, i) => ({ h: h || `Colonne ${i + 1}`, i })).filter(x => !used.has(x.i)).map(x => x.h);
  });
  protected readonly previewFields = computed(() => this.fields().filter(f => this.table().mapping[f.key] != null));
  protected readonly preview = computed(() => {
    const t = this.table();
    return t.rows.slice(0, PREVIEW_ROWS).map(r => ({ line: r.line, values: rowValues(t, r) }));
  });
  protected readonly blockers = computed(() => this.tables()
    .filter(t => t.target && missingRequired(t).length)
    .map(t => `${t.sheet ?? TARGETS[t.target!].label} : ${missingRequired(t).map(f => f.label).join(', ')}`));
  protected readonly nothing = computed(() => !this.tables().some(t => t.target));
  protected readonly updateText = computed(() => {
    if (this.report()) return 'Si une fiche existe déjà (même CIN ou même e-mail pour une personne, même DOI pour une publication), ses informations seront remplacées par celles du fichier.';
    const t = this.table()?.target;
    if (!t || PERSON_TYPES.includes(t)) return 'Si une personne existe déjà (même CIN ou même e-mail), ses informations seront remplacées par celles du fichier.';
    return `Si ${TARGETS[t].singular === 'événement' ? 'un' : 'une'} ${TARGETS[t].singular} existe déjà (${TARGETS[t].matchHint}), ses informations seront remplacées par celles du fichier.`;
  });

  protected readonly display = displayValue;
  protected required(f: FieldDef): boolean {
    return isRequired(f, this.table().mapping);
  }

  protected missingIn(t: ImportTable): number {
    return missingRequired(t).length;
  }

  protected setColumn(field: FieldDef, value: string): void {
    const col = value === '' ? null : Number(value);
    this.patch(t => {
      const mapping = { ...t.mapping };
      if (col !== null) for (const k of Object.keys(mapping)) if (mapping[k] === col) mapping[k] = null;
      mapping[field.key] = col;
      const dateFormats = { ...t.dateFormats };
      if (field.kind === 'date' && col !== null) dateFormats[field.key] = detectDateFormat(t.rows.slice(0, 50).map(r => r.cells[col] ?? ''));
      return { ...t, mapping, dateFormats };
    });
  }

  protected setFormat(field: FieldDef, format: string): void {
    this.patch(t => ({ ...t, dateFormats: { ...t.dateFormats, [field.key]: format as DateFormat } }));
  }

  protected setTarget(value: string): void {
    this.patch(t => retarget(t, (value || null) as ImportTarget | null));
  }

  private patch(fn: (t: ImportTable) => ImportTable): void {
    const i = this.active();
    this.tables.update(list => list.map((t, k) => (k === i ? fn(t) : t)));
  }

  protected onTabKey(e: KeyboardEvent): void {
    const n = this.tables().length;
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const next = (this.active() + keys[e.key] + n) % n;
    this.active.set(next);
    (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  }

  protected submit(): void {
    if (this.blockers().length || this.nothing()) return;
    this.next.emit();
  }
}
