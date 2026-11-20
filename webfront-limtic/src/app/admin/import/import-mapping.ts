import { StorageHelper } from '../../helpers/storage.helper';
import { DateFormat, ImportRequest, ImportTarget } from '../../models/import.model';
import { maskCin } from '../audit/audit-labels';
import { FieldDef, TARGETS, importableFields } from '../core/entity-fields';
import { ImportRow, ImportTable, ParsedSheet } from './import-state';

const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd']);

/** « Date d'inscription * » → « date inscription ». */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .split(' ').filter(w => w && !STOP.has(w)).join(' ');
}

function bigrams(s: string): string[] {
  const t = s.replace(/ /g, '');
  return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2));
}

/** Similarité de deux intitulés, de 0 à 1 (égalité, inclusion, coefficient de Dice). */
export function similarity(a: string, b: string): number {
  const x = normalize(a);
  const y = normalize(b);
  if (!x || !y) return 0;
  if (x === y || x.replace(/ /g, '') === y.replace(/ /g, '')) return 1;
  if (Math.min(x.length, y.length) >= 4 && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `))) return 0.82;
  const bx = bigrams(x);
  const by = bigrams(y);
  if (!bx.length || !by.length) return 0;
  const pool = [...by];
  let hits = 0;
  for (const g of bx) {
    const i = pool.indexOf(g);
    if (i >= 0) { hits++; pool.splice(i, 1); }
  }
  return (2 * hits) / (bx.length + by.length);
}

const candidates = (f: FieldDef) => [f.label, f.key, ...(f.aliases ?? [])];
const score = (header: string, f: FieldDef) => Math.max(...candidates(f).map(c => similarity(header, c)));

const THRESHOLD = 0.72;

/** Ligne d'en-tête : celle, parmi les 10 premières, dont les cellules ressemblent le plus aux champs du site. */
export function detectHeaderRow(rows: string[][], target: ImportTarget): number {
  const fields = importableFields(target);
  let best = 0;
  let bestScore = -Infinity;
  rows.slice(0, 10).forEach((row, i) => {
    const filled = row.filter(Boolean);
    if (!filled.length) return;
    const matches = filled.filter(c => fields.some(f => score(c, f) >= THRESHOLD)).length;
    const textual = filled.filter(c => !/^[\d\s/.,:-]+$/.test(c) && c.length < 60).length;
    const s = matches * 3 + textual - (row.length - filled.length) * 0.5;
    if (s > bestScore) { best = i; bestScore = s; }
  });
  return best;
}

const memoKey = (t: ImportTarget) => `limtic_import_map_${t}`;
const IGNORED = '__ignore';

function remembered(target: ImportTarget): Record<string, string> {
  try {
    return JSON.parse(StorageHelper.get(memoKey(target)) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/** Mémorise les associations validées pour le prochain import du même type. */
export function rememberMapping(table: ImportTable): void {
  if (!table.target) return;
  const memo = remembered(table.target);
  const used = new Set<number>();
  for (const [field, col] of Object.entries(table.mapping)) {
    if (col === null) continue;
    memo[normalize(table.headers[col])] = field;
    used.add(col);
  }
  const fields = importableFields(table.target);
  table.headers.forEach((h, i) => {
    if (h && !used.has(i) && (memo[normalize(h)] || fields.some(f => score(h, f) >= THRESHOLD))) memo[normalize(h)] = IGNORED;
  });
  StorageHelper.set(memoKey(table.target), JSON.stringify(memo));
}

/** Association automatique : mémoire du dernier import, puis similarité des intitulés (une colonne par champ). */
export function autoMap(headers: string[], target: ImportTarget): Record<string, number | null> {
  const fields = importableFields(target);
  const memo = remembered(target);
  const mapping: Record<string, number | null> = Object.fromEntries(fields.map(f => [f.key, null]));
  const taken = new Set<number>();

  headers.forEach((h, col) => {
    const field = memo[normalize(h)];
    if (field === IGNORED) taken.add(col);
    else if (field && field in mapping && mapping[field] === null) { mapping[field] = col; taken.add(col); }
  });

  const pairs: { field: string; col: number; s: number }[] = [];
  for (const f of fields) {
    if (mapping[f.key] !== null) continue;
    headers.forEach((h, col) => {
      if (taken.has(col) || !h) return;
      const s = score(h, f);
      if (s >= THRESHOLD) pairs.push({ field: f.key, col, s });
    });
  }
  pairs.sort((a, b) => b.s - a.s);
  for (const p of pairs) {
    if (mapping[p.field] !== null || taken.has(p.col)) continue;
    mapping[p.field] = p.col;
    taken.add(p.col);
  }
  return mapping;
}

/** Format de date le plus probable d'après un échantillon de valeurs. */
export function detectDateFormat(samples: string[]): DateFormat {
  const values = samples.map(s => s.trim()).filter(Boolean);
  if (values.some(v => /^\d{4}-\d{1,2}-\d{1,2}/.test(v))) return 'AAAA-MM-JJ';
  if (values.some(v => /^\d{1,2}\.\d{1,2}\.\d{4}$/.test(v))) return 'JJ.MM.AAAA';
  if (values.some(v => /^\d{1,2}-\d{1,2}-\d{4}$/.test(v))) return 'JJ-MM-AAAA';
  const slash = values.map(v => /^(\d{1,2})\/(\d{1,2})\/\d{4}$/.exec(v)).filter((m): m is RegExpExecArray => !!m);
  if (slash.some(m => Number(m[2]) > 12) && !slash.some(m => Number(m[1]) > 12)) return 'MM/JJ/AAAA';
  return 'JJ/MM/AAAA';
}

/** Date lue selon le format choisi → AAAA-MM-JJ, ou `null` si elle n'existe pas. */
export function parseDate(value: string, format: DateFormat): string | null {
  const v = value.trim();
  if (!v) return null;
  const parts = v.split(/[/.\-\sT]/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.slice(0, 3).some(n => !Number.isInteger(n))) return null;
  const [a, b, c] = parts;
  const [y, m, d] = format === 'AAAA-MM-JJ' ? [a, b, c] : format === 'MM/JJ/AAAA' ? [c, a, b] : [c, b, a];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y < 1900 || date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Construit le tableau d'une feuille : en-tête, lignes de données, associations et formats de date proposés. */
export function buildTable(sheet: ParsedSheet, target: ImportTarget | null, sheetName: string | null, headerRow?: number): ImportTable {
  const header = headerRow ?? (target ? detectHeaderRow(sheet.rows, target) : 0);
  const headers = (sheet.rows[header] ?? []).map(h => h.trim());
  const rows: ImportRow[] = sheet.rows.slice(header + 1)
    .map((cells, i) => ({ line: header + i + 2, cells }))
    .filter(r => r.cells.some(Boolean));
  const table: ImportTable = { sheet: sheetName, target, headerRow: header, headers, rows, mapping: {}, dateFormats: {} };
  return target ? retarget(table, target) : table;
}

export function retarget(table: ImportTable, target: ImportTarget | null): ImportTable {
  if (!target) return { ...table, target, mapping: {}, dateFormats: {} };
  const mapping = autoMap(table.headers, target);
  const dateFormats: Record<string, DateFormat> = {};
  for (const f of importableFields(target)) {
    if (f.kind !== 'date') continue;
    const col = mapping[f.key];
    dateFormats[f.key] = col === null ? 'JJ/MM/AAAA' : detectDateFormat(table.rows.slice(0, 50).map(r => r.cells[col] ?? ''));
  }
  return { ...table, target, mapping, dateFormats };
}

/** Feuille du rapport d'activité → type, d'après son nom (« Doctorants 2025 » → doctorants). */
export function guessTarget(sheetName: string): ImportTarget | null {
  let best: ImportTarget | null = null;
  let bestScore = 0;
  for (const t of Object.values(TARGETS)) {
    const s = Math.max(similarity(sheetName, t.label), similarity(sheetName, t.singular), ...normalize(sheetName).split(' ').map(w => similarity(w, t.label)));
    if (s > bestScore) { best = t.key; bestScore = s; }
  }
  return bestScore >= 0.7 ? best : null;
}

export function isRequired(f: FieldDef, mapping: Record<string, number | null>): boolean {
  return !!f.required && !(f.unless && mapping[f.unless] != null);
}

/** Champs obligatoires sans colonne associée. */
export function missingRequired(table: ImportTable): FieldDef[] {
  if (!table.target) return [];
  return importableFields(table.target).filter(f => isRequired(f, table.mapping) && table.mapping[f.key] == null);
}

const LIST_SPLIT = /\s*[|;,]\s*/;

/** Valeurs normalisées d'une ligne, telles qu'envoyées au serveur. */
export function rowValues(table: ImportTable, row: ImportRow): Record<string, string> {
  const out: Record<string, string> = {};
  if (!table.target) return out;
  for (const f of importableFields(table.target)) {
    const col = table.mapping[f.key];
    if (col == null) continue;
    const raw = (row.cells[col] ?? '').trim();
    out[f.key] = normalizeValue(f, raw, table.dateFormats[f.key]);
  }
  if (out['nomComplet'] && !out['nom'] && !out['prenom']) {
    const [prenom, ...nom] = out['nomComplet'].split(/\s+/);
    out['prenom'] = prenom;
    out['nom'] = nom.join(' ');
  }
  return out;
}

function normalizeValue(f: FieldDef, raw: string, format: DateFormat | undefined): string {
  if (!raw) return '';
  switch (f.kind) {
    case 'date': return parseDate(raw, format ?? 'JJ/MM/AAAA') ?? raw;
    case 'cin': return raw.replace(/[\s.-]/g, '');
    case 'email': return raw.toLowerCase();
    case 'list':
    case 'persons': return raw.split(LIST_SPLIT).filter(Boolean).join(' | ');
    case 'enum': {
      const n = normalize(raw);
      const hit = Object.entries(f.options ?? {}).find(([code, label]) => normalize(code) === n || normalize(label) === n);
      return hit ? hit[0] : raw;
    }
    default: return raw;
  }
}

/** Valeur lisible pour l'aperçu : CIN masqué, date en JJ/MM/AAAA, code remplacé par son libellé. */
export function displayValue(f: FieldDef, value: string): string {
  if (!value) return '';
  if (f.kind === 'cin') return maskCin(value);
  if (f.kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split('-').reverse().join('/');
  if (f.kind === 'enum') return f.options?.[value] ?? value;
  if (f.kind === 'list' || f.kind === 'persons') return value.split(' | ').join(', ');
  return value;
}

/** Corps envoyé au serveur (vérification puis import). Les feuilles ignorées ne sont pas envoyées. */
export function toRequest(fichier: string, tables: ImportTable[], mettreAJour: boolean): ImportRequest {
  return {
    fichier,
    mettreAJour,
    tableaux: tables.filter((t): t is ImportTable & { target: ImportTarget } => !!t.target).map(t => ({
      type: t.target,
      feuille: t.sheet,
      associations: Object.fromEntries(Object.entries(t.mapping).filter(([, c]) => c != null).map(([f, c]) => [f, t.headers[c!]])),
      lignes: t.rows.map(r => ({ ligne: r.line, valeurs: rowValues(t, r) })),
    })),
  };
}
