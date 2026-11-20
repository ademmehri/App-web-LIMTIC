import { DateFormat, ImportTarget } from '../../models/import.model';

export interface ParsedSheet {
  name: string;
  /** Cellules brutes, lignes vides retirées en fin de feuille. */
  rows: string[][];
}

export interface ParsedFile {
  name: string;
  size: number;
  format: 'csv' | 'xlsx';
  /** CSV : « UTF-8 » ou « Windows-1252 ». */
  encoding: string | null;
  /** CSV : séparateur détecté. */
  delimiter: string | null;
  sheets: ParsedSheet[];
}

export interface ImportRow {
  /** Numéro de ligne dans le fichier d'origine (1 = première ligne). */
  line: number;
  cells: string[];
}

/** Un tableau à importer : le CSV, ou une feuille Excel. */
export interface ImportTable {
  sheet: string | null;
  /** `null` : feuille ignorée (rapport d'activité). */
  target: ImportTarget | null;
  /** Index de la ligne d'en-tête dans la feuille. */
  headerRow: number;
  headers: string[];
  rows: ImportRow[];
  /** Champ du site → index de colonne, `null` : non importé. */
  mapping: Record<string, number | null>;
  dateFormats: Record<string, DateFormat>;
}

export const DATE_FORMATS: DateFormat[] = ['JJ/MM/AAAA', 'AAAA-MM-JJ', 'JJ-MM-AAAA', 'JJ.MM.AAAA', 'MM/JJ/AAAA'];

export const MAX_BYTES = 10 * 1024 * 1024;
export const PREVIEW_ROWS = 10;
