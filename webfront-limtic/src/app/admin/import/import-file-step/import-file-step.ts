import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, input, output, signal } from '@angular/core';

import { ImportType } from '../../../models/import.model';
import { Icon } from '../../../shared/icon/icon';
import { IMPORT_TYPES, isTarget } from '../../core/entity-fields';
import { FileDropzone, formatSize } from '../../ui/file-dropzone/file-dropzone';
import { detectHeaderRow } from '../import-mapping';
import { ParseAborted, ParseHandle, parseFile } from '../import-parse';
import { MAX_BYTES, ParsedFile } from '../import-state';
import { downloadTemplate } from '../import-templates';

export interface FileChoice {
  file: ParsedFile;
  /** Feuille choisie (Excel, hors rapport d'activité). */
  sheet: string | null;
  headerRow: number;
}

interface Reading {
  name: string;
  size: number;
  ratio: number;
  started: number;
  /** Début de la pause en cours (exclue de l'estimation du temps restant). */
  pausedAt: number | null;
  pausable: boolean;
}

/** Étape 1 : type de données, modèle, dépôt et lecture du fichier (séparateur, encodage, en-tête, feuille). */
@Component({
  selector: 'app-import-file-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FileDropzone],
  templateUrl: './import-file-step.html',
  styleUrls: ['../import-step.css', './import-file-step.css', './import-file-progress.css'],
})
export class ImportFileStep implements OnInit, OnDestroy {
  readonly type = input<ImportType | null>(null);
  /** Type imposé par le tableau d'origine : affiché en résumé, modifiable sur demande. */
  readonly preset = input(false);
  readonly allowed = input<ImportType[]>(IMPORT_TYPES.map(t => t.key));
  readonly initial = input<FileChoice | null>(null);

  readonly typeChange = output<ImportType>();
  readonly ready = output<FileChoice>();
  readonly cancel = output<void>();
  readonly help = output<void>();

  protected readonly maxBytes = MAX_BYTES;
  protected readonly size = formatSize;
  protected readonly editingType = signal(false);
  protected readonly reading = signal<Reading | null>(null);
  protected readonly parsed = signal<ParsedFile | null>(null);
  protected readonly sheet = signal<string | null>(null);
  protected readonly headerRow = signal(0);
  protected readonly error = signal('');
  protected readonly downloading = signal(false);
  private handle: ParseHandle | null = null;

  protected readonly types = computed(() => IMPORT_TYPES.filter(t => this.allowed().includes(t.key)));
  protected readonly current = computed(() => IMPORT_TYPES.find(t => t.key === this.type()) ?? null);
  protected readonly showPicker = computed(() => !this.preset() || this.editingType() || !this.type());
  protected readonly isReport = computed(() => this.type() === 'rapport');

  protected readonly activeRows = computed(() => {
    const f = this.parsed();
    if (!f) return [];
    return (f.sheets.find(s => s.name === this.sheet()) ?? f.sheets[0])?.rows ?? [];
  });
  protected readonly headerOptions = computed(() => this.activeRows().slice(0, 10).map((r, i) => ({
    index: i,
    label: `Ligne ${i + 1} : ${r.filter(Boolean).slice(0, 3).join(' · ') || 'vide'}${r.filter(Boolean).length > 3 ? '…' : ''}`,
  })));
  protected readonly dataRows = computed(() => Math.max(0, this.activeRows().length - this.headerRow() - 1));
  protected readonly filledSheets = computed(() => (this.parsed()?.sheets ?? []).filter(s => s.rows.length > 1));

  protected readonly percent = computed(() => Math.round((this.reading()?.ratio ?? 0) * 100));
  protected readonly remaining = computed(() => {
    const r = this.reading();
    if (r?.pausedAt) return 'En pause';
    if (!r || r.ratio <= 0.02) return 'Estimation en cours';
    const s = ((Date.now() - r.started) / r.ratio) * (1 - r.ratio) / 1000;
    return s < 1 ? 'Moins d’une seconde' : `Environ ${Math.ceil(s)} s restante${Math.ceil(s) > 1 ? 's' : ''}`;
  });
  /** Annonce vocale par paliers de 25 %, pour ne pas saturer le lecteur d'écran. */
  protected readonly announce = computed(() => {
    const r = this.reading();
    return r ? `Lecture du fichier : ${Math.floor(r.ratio * 4) * 25} %` : '';
  });

  protected readonly blocker = computed(() => {
    if (!this.type()) return 'Choisissez le type de données à importer.';
    const f = this.parsed();
    if (!f) return 'Déposez un fichier pour continuer.';
    if (this.isReport() && f.format !== 'xlsx') return 'Le rapport d’activité s’importe depuis un classeur Excel (.xlsx).';
    if (this.isReport() ? !this.filledSheets().length : this.dataRows() === 0) return 'Le fichier ne contient aucune ligne de données sous l’en-tête.';
    return '';
  });

  ngOnInit(): void {
    const init = this.initial();
    if (!init) return;
    this.parsed.set(init.file);
    this.sheet.set(init.sheet);
    this.headerRow.set(init.headerRow);
  }

  ngOnDestroy(): void {
    this.handle?.abort();
  }

  protected pickType(t: ImportType): void {
    this.typeChange.emit(t);
    this.editingType.set(false);
    queueMicrotask(() => this.redetectHeader());
  }

  protected async template(): Promise<void> {
    const t = this.type();
    if (!t) return;
    this.downloading.set(true);
    try {
      await downloadTemplate(t);
    } finally {
      this.downloading.set(false);
    }
  }

  protected read(files: File[]): void {
    const file = files[0];
    if (!file) return;
    this.error.set('');
    this.parsed.set(null);
    const handle = parseFile(file, ratio => this.reading.update(r => (r ? { ...r, ratio } : r)));
    this.handle = handle;
    this.reading.set({ name: file.name, size: file.size, ratio: 0, started: Date.now(), pausedAt: null, pausable: handle.pausable });
    handle.result.then(
      parsed => {
        if (this.handle !== handle) return;
        this.handle = null;
        this.reading.set(null);
        this.parsed.set(parsed);
        this.sheet.set(parsed.sheets.find(s => s.rows.length > 1)?.name ?? parsed.sheets[0]?.name ?? null);
        this.redetectHeader();
      },
      err => {
        if (this.handle !== handle) return;
        this.handle = null;
        this.reading.set(null);
        if (!(err instanceof ParseAborted)) {
          this.error.set('Le fichier n’a pas pu être lu. Vérifiez qu’il s’agit d’un CSV ou d’un classeur Excel (.xlsx) non protégé par un mot de passe, puis déposez-le à nouveau.');
        }
      },
    );
  }

  protected togglePause(): void {
    const r = this.reading();
    if (!r || !this.handle) return;
    if (r.pausedAt) {
      this.handle.resume();
      this.reading.set({ ...r, pausedAt: null, started: r.started + (Date.now() - r.pausedAt) });
    } else {
      this.handle.pause();
      this.reading.set({ ...r, pausedAt: Date.now() });
    }
  }

  protected abort(): void {
    this.handle?.abort();
    this.handle = null;
    this.reading.set(null);
  }

  protected replace(): void {
    this.parsed.set(null);
    this.error.set('');
  }

  protected setSheet(name: string): void {
    this.sheet.set(name);
    this.redetectHeader();
  }

  private redetectHeader(): void {
    const t = this.type();
    this.headerRow.set(isTarget(t) ? detectHeaderRow(this.activeRows(), t) : 0);
  }

  protected next(): void {
    const f = this.parsed();
    if (this.blocker() || !f) return;
    this.ready.emit({ file: f, sheet: this.isReport() ? null : this.sheet(), headerRow: this.headerRow() });
  }
}
