import { ChangeDetectionStrategy, Component, OnInit, computed, input, output, signal } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { SectionRow } from '../../../../models/report.model';
import { RECORD_STATE_LABEL } from '../../../../report/campaign-rules';
import { FieldDef, REFERENCE_LISTS, ReferenceList, ReportSectionConfig } from '../../../../report/report-sections.config';
import { SidePanel } from '../../../ui/side-panel/side-panel';
import { dateTime } from '../../report-format';
import { FieldHint } from '../field-hint/field-hint';
import { FormSection } from '../form-section/form-section';

export interface FormSave {
  valeurs: Record<string, string | null>;
  fichiers: Record<string, File>;
}

type Values = Record<string, string>;
const MAX_FILE = 10 * 1024 * 1024;

/**
 * Ajout ou modification d'une ligne d'une rubrique propre au rapport (F8, F10, F11, F12, F16), dans le panneau
 * latéral : sections et champs définis par la configuration, champs obligatoires, aide « i », listes de
 * référence, puis informations communes en lecture seule (année, état, auteur, validation, dernier rejet).
 */
@Component({
  selector: 'app-section-form-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, SidePanel, FormSection, FieldHint],
  templateUrl: './section-form-panel.html',
  styleUrl: './section-form-panel.css',
})
export class SectionFormPanel implements OnInit {
  readonly config = input.required<ReportSectionConfig>();
  readonly row = input<SectionRow | null>(null);
  readonly year = input.required<number>();
  /** Listes construites à partir des données du site (établissements, chercheurs). */
  readonly dynamicLists = input<Partial<Record<ReferenceList, string[]>>>({});
  readonly busy = input(false);
  readonly readOnly = input(false);

  readonly save = output<FormSave>();
  readonly closed = output<void>();

  protected readonly v = signal<Values>({});
  private readonly initial = signal('');
  protected readonly files = signal<Record<string, File>>({});
  protected readonly fileErrors = signal<Record<string, string>>({});
  protected readonly submitted = signal(false);
  protected readonly stateLabel = RECORD_STATE_LABEL;
  protected readonly dateTime = dateTime;

  ngOnInit(): void {
    const src = this.row()?.valeurs ?? {};
    const init: Values = Object.fromEntries((this.config().formulaire?.champs ?? []).map(f => [f.key, src[f.key] ?? (f.key === 'annee' ? String(this.year()) : '')]));
    this.v.set(init);
    this.initial.set(JSON.stringify(init));
  }

  protected readonly sections = computed(() => {
    const f = this.config().formulaire;
    return (f?.sections ?? []).map(s => ({ ...s, champs: f!.champs.filter(c => c.section === s.key) }));
  });

  protected readonly dirty = computed(() => JSON.stringify(this.v()) !== this.initial() || Object.keys(this.files()).length > 0);
  protected readonly wasValidated = computed(() => this.row()?.etat === 'VALIDE');

  protected readonly errors = computed(() => {
    const v = this.v();
    const e: Record<string, string> = { ...this.fileErrors() };
    for (const f of this.config().formulaire?.champs ?? []) {
      const val = (v[f.key] ?? '').trim();
      const hasFile = f.kind === 'file' && (!!this.files()[f.key] || !!val);
      if (f.required && !val && !hasFile) e[f.key] = f.kind === 'select' ? `Choisissez : ${f.label.toLowerCase()}.` : `Indiquez : ${f.label.toLowerCase()}.`;
      else if (val && f.kind === 'year' && !/^\d{4}$/.test(val)) e[f.key] = 'Année sur 4 chiffres.';
      else if (val && f.key === 'isbn' && !/^(97[89])?\d{9}[\dX]$/i.test(val.replace(/[-\s]/g, ''))) e[f.key] = 'ISBN à 10 ou 13 chiffres.';
    }
    if (v['debut'] && v['fin'] && v['fin'] < v['debut']) e['fin'] = 'La date de fin doit suivre la date de début.';
    return e;
  });
  protected readonly errorCount = computed(() => Object.keys(this.errors()).length);

  protected optionsOf(f: FieldDef): string[] {
    const list = f.list ? this.dynamicLists()[f.list] ?? REFERENCE_LISTS[f.list] ?? [] : [];
    const current = this.v()[f.key];
    return current && !list.includes(current) ? [current, ...list] : list;
  }

  protected set(key: string, e: Event): void {
    const value = (e.target as HTMLInputElement).value;
    this.v.update(v => ({ ...v, [key]: value }));
  }

  protected pickFile(key: string, e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const err = file.type !== 'application/pdf' ? 'Choisissez un fichier PDF.' : file.size > MAX_FILE ? 'Le fichier dépasse 10 Mo.' : null;
    this.fileErrors.update(x => {
      const next = { ...x };
      if (err) next[key] = err; else delete next[key];
      return next;
    });
    if (!err) this.files.update(f => ({ ...f, [key]: file }));
  }

  protected err(key: string): string | null {
    return this.submitted() ? this.errors()[key] ?? null : null;
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.errorCount()) {
      queueMicrotask(() => document.querySelector<HTMLElement>('.sfp [aria-invalid="true"]')?.focus());
      return;
    }
    const valeurs = Object.fromEntries(Object.entries(this.v()).map(([k, val]) => [k, val.trim() || null]));
    this.save.emit({ valeurs, fichiers: this.files() });
  }

  markSaved(): void {
    this.initial.set(JSON.stringify(this.v()));
    this.files.set({});
  }
}
