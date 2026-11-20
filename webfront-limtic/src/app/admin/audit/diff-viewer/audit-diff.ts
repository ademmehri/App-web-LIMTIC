import { AuditEntity, AuditFile, AuditValue } from '../../../models/audit.model';
import { FieldDef, FieldKind, fieldsForEntity } from '../../core/entity-fields';
import { maskCin } from '../audit-labels';
import { DiffOp, DiffToken, WordDiff, block, wordDiff } from './word-diff';

export type DiffSide =
  | { type: 'text'; tokens: DiffToken[] }
  | { type: 'list'; items: DiffToken[] }
  | { type: 'file'; file: AuditFile | null; op: DiffOp };

export interface DiffField {
  key: string;
  label: string;
  kind: FieldKind;
  changed: boolean;
  before: DiffSide;
  after: DiffSide;
  removed: number;
  added: number;
}

export interface DiffGroup {
  label: string;
  changed: DiffField[];
  unchanged: DiffField[];
  removed: number;
  added: number;
}

const OTHER = 'Autres informations';
const DATE = /^\d{4}-\d{2}-\d{2}/;

const humanize = (key: string) => {
  const s = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const isFile = (v: AuditValue | undefined): v is AuditFile => !!v && typeof v === 'object' && !Array.isArray(v) && 'nom' in v;

/** Valeur affichable : CIN masqué, date au format français, code remplacé par son libellé. */
function text(v: AuditValue | undefined, def: FieldDef | undefined): string {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  const s = String(v);
  if (def?.kind === 'cin' || def?.key === 'cin') return maskCin(s);
  if (def?.options?.[s]) return def.options[s];
  if ((def?.kind === 'date' || !def) && DATE.test(s) && s.length <= 25) {
    const [y, m, d] = s.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  return s;
}

const list = (v: AuditValue | undefined): string[] =>
  Array.isArray(v) ? v.map(String) : v === null || v === undefined || v === '' ? [] : [String(v)];

function compare(key: string, def: FieldDef | undefined, a: AuditValue | undefined, b: AuditValue | undefined): DiffField {
  const kind: FieldKind = def?.kind ?? (Array.isArray(a) || Array.isArray(b) ? 'list' : isFile(a) || isFile(b) ? 'file' : 'text');
  const base = { key, label: def?.label ?? humanize(key), kind };

  if (kind === 'file' || isFile(a) || isFile(b)) {
    const fa = isFile(a) ? a : null;
    const fb = isFile(b) ? b : null;
    const changed = (fa?.nom ?? '') !== (fb?.nom ?? '') || (fa?.taille ?? null) !== (fb?.taille ?? null);
    return {
      ...base, kind: 'file', changed,
      before: { type: 'file', file: fa, op: changed ? 'del' : 'same' },
      after: { type: 'file', file: fb, op: changed ? 'ins' : 'same' },
      removed: changed && fa ? 1 : 0, added: changed && fb ? 1 : 0,
    };
  }

  if (kind === 'list' || kind === 'persons' || Array.isArray(a) || Array.isArray(b)) {
    const la = list(a);
    const lb = list(b);
    const before = la.map(t => ({ text: t, op: (lb.includes(t) ? 'same' : 'del') as DiffOp }));
    const after = lb.map(t => ({ text: t, op: (la.includes(t) ? 'same' : 'ins') as DiffOp }));
    const removed = before.filter(t => t.op === 'del').length;
    const added = after.filter(t => t.op === 'ins').length;
    return { ...base, kind: 'list', changed: removed + added > 0, before: { type: 'list', items: before }, after: { type: 'list', items: after }, removed, added };
  }

  const ta = text(a, def);
  const tb = text(b, def);
  if (ta === tb) {
    const same = ta ? [{ text: ta, op: 'same' as DiffOp }] : [];
    return { ...base, changed: false, before: { type: 'text', tokens: same }, after: { type: 'text', tokens: same }, removed: 0, added: 0 };
  }
  const words = kind === 'long' || (kind === 'text' && (ta.includes(' ') || tb.includes(' ')));
  const d: WordDiff = words && ta && tb ? wordDiff(ta, tb) : block(ta, tb);
  return { ...base, changed: true, before: { type: 'text', tokens: d.before }, after: { type: 'text', tokens: d.after }, removed: d.removed, added: d.added };
}

/** Champs regroupés comme dans les formulaires, dans l'ordre des formulaires. */
export function buildDiff(entity: AuditEntity, avant: Record<string, AuditValue> | null, apres: Record<string, AuditValue> | null): DiffGroup[] {
  const a = avant ?? {};
  const b = apres ?? {};
  const defs = fieldsForEntity(entity);
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !/mot.?de.?passe|password/i.test(k));
  const ordered = [
    ...defs.filter(d => keys.includes(d.key)).map(d => ({ key: d.key, def: d as FieldDef | undefined })),
    ...keys.filter(k => !defs.some(d => d.key === k)).map(k => ({ key: k, def: undefined })),
  ];

  const groups = new Map<string, DiffGroup>();
  for (const { key, def } of ordered) {
    const label = def?.group ?? OTHER;
    const g = groups.get(label) ?? { label, changed: [], unchanged: [], removed: 0, added: 0 };
    const f = compare(key, def, a[key], b[key]);
    if (f.changed) { g.changed.push(f); g.removed += f.removed; g.added += f.added; }
    else g.unchanged.push(f);
    groups.set(label, g);
  }
  return [...groups.values()];
}
