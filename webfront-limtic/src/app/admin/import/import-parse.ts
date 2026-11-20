import type { Parser } from 'papaparse';

import { ParsedFile, ParsedSheet } from './import-state';

/** Lecture en cours : progression, pause (CSV uniquement), abandon. */
export interface ParseHandle {
  readonly pausable: boolean;
  pause(): void;
  resume(): void;
  abort(): void;
  readonly result: Promise<ParsedFile>;
}

export class ParseAborted extends Error {}

const clean = (rows: unknown[][]): string[][] => {
  const out = rows.map(r => r.map(c => (c === null || c === undefined ? '' : String(c).trim())));
  while (out.length && out[out.length - 1].every(c => !c)) out.pop();
  return out;
};

/** UTF-8 si l'échantillon se décode sans erreur, Windows-1252 sinon (exports Excel « CSV » sous Windows). */
async function detectEncoding(file: File): Promise<'UTF-8' | 'Windows-1252'> {
  const sample = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  if (sample[0] === 0xef && sample[1] === 0xbb && sample[2] === 0xbf) return 'UTF-8';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(sample.subarray(0, sample.length - 4));
    return 'UTF-8';
  } catch {
    return 'Windows-1252';
  }
}

/**
 * Lit un CSV (Papa Parse, par blocs, avec détection du séparateur et de l'encodage)
 * ou un classeur Excel (SheetJS). Les deux bibliothèques ne sont chargées qu'à la demande.
 */
export function parseFile(file: File, onProgress: (ratio: number) => void): ParseHandle {
  return /\.xlsx$/i.test(file.name) ? parseExcel(file, onProgress) : parseCsv(file, onProgress);
}

function parseCsv(file: File, onProgress: (ratio: number) => void): ParseHandle {
  let parser: Parser | null = null;
  let paused = false;
  let aborted = false;

  const result = (async (): Promise<ParsedFile> => {
    const [encoding, mod] = await Promise.all([detectEncoding(file), import('papaparse')]);
    const Papa = mod.default;
    if (aborted) throw new ParseAborted();
    return new Promise<ParsedFile>((resolve, reject) => {
      const rows: string[][] = [];
      let delimiter: string | null = null;
      Papa.parse<string[]>(file, {
        encoding,
        delimitersToGuess: [';', ',', '\t', '|'],
        skipEmptyLines: 'greedy',
        chunkSize: 512 * 1024,
        chunk: (res, p) => {
          parser = p;
          if (aborted) { p.abort(); return; }
          if (paused) p.pause();
          delimiter ??= res.meta.delimiter;
          for (const r of res.data) rows.push(r);
          onProgress(Math.min(1, res.meta.cursor / Math.max(1, file.size)));
        },
        complete: () => {
          if (aborted) { reject(new ParseAborted()); return; }
          onProgress(1);
          resolve({ name: file.name, size: file.size, format: 'csv', encoding, delimiter, sheets: [{ name: file.name, rows: clean(rows) }] });
        },
        error: (err: Error) => reject(err),
      });
    });
  })();

  return {
    pausable: true,
    pause: () => { paused = true; parser?.pause(); },
    resume: () => { paused = false; parser?.resume(); },
    abort: () => { aborted = true; parser?.abort(); },
    result,
  };
}

function parseExcel(file: File, onProgress: (ratio: number) => void): ParseHandle {
  let reader: FileReader | null = null;
  let aborted = false;

  const result = (async (): Promise<ParsedFile> => {
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      reader = new FileReader();
      reader.onprogress = e => e.lengthComputable && onProgress(0.8 * (e.loaded / e.total));
      reader.onload = () => resolve(reader!.result as ArrayBuffer);
      reader.onerror = () => reject(reader!.error);
      reader.onabort = () => reject(new ParseAborted());
      reader.readAsArrayBuffer(file);
    });
    const XLSX = await import('xlsx');
    if (aborted) throw new ParseAborted();
    const book = XLSX.read(buffer, { type: 'array', cellDates: true, dense: true });
    const sheets: ParsedSheet[] = book.SheetNames.map(name => ({
      name,
      rows: clean(XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, raw: false, dateNF: 'yyyy-mm-dd', defval: '', blankrows: false })),
    }));
    onProgress(1);
    return { name: file.name, size: file.size, format: 'xlsx', encoding: null, delimiter: null, sheets };
  })();

  return {
    pausable: false,
    pause: () => undefined,
    resume: () => undefined,
    abort: () => { aborted = true; (reader as FileReader | null)?.abort(); },
    result,
  };
}

/** Classeur Excel (modèle du rapport d'activité) : une feuille par tableau. */
export async function buildWorkbook(sheets: { name: string; rows: string[][] }[]): Promise<Blob> {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    ws['!cols'] = (s.rows[0] ?? []).map(h => ({ wch: Math.max(14, Math.min(40, h.length + 4)) }));
    XLSX.utils.book_append_sheet(book, ws, s.name.slice(0, 31));
  }
  const out = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
