export type DiffOp = 'same' | 'del' | 'ins';

export interface DiffToken {
  text: string;
  op: DiffOp;
}

export interface WordDiff {
  before: DiffToken[];
  after: DiffToken[];
  /** Passages supprimés / ajoutés. */
  removed: number;
  added: number;
}

/** Au-delà, la comparaison mot à mot devient coûteuse : le texte est comparé en bloc. */
const MAX_CELLS = 600_000;

const tokenize = (s: string) => s.match(/\s+|[\p{L}\p{N}’'_-]+|[^\s\p{L}\p{N}]/gu) ?? [];

/** Comparaison mot à mot (plus longue sous-séquence commune). */
export function wordDiff(a: string, b: string): WordDiff {
  const x = tokenize(a);
  const y = tokenize(b);
  if (x.length * y.length > MAX_CELLS) return block(a, b);

  const n = x.length;
  const m = y.length;
  const lcs = new Uint32Array((n + 1) * (m + 1));
  const at = (i: number, j: number) => i * (m + 1) + j;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[at(i, j)] = x[i] === y[j] ? lcs[at(i + 1, j + 1)] + 1 : Math.max(lcs[at(i + 1, j)], lcs[at(i, j + 1)]);
    }
  }

  const before: DiffToken[] = [];
  const after: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { before.push({ text: x[i], op: 'same' }); after.push({ text: y[j], op: 'same' }); i++; j++; }
    else if (lcs[at(i + 1, j)] >= lcs[at(i, j + 1)]) before.push({ text: x[i++], op: 'del' });
    else after.push({ text: y[j++], op: 'ins' });
  }
  while (i < n) before.push({ text: x[i++], op: 'del' });
  while (j < m) after.push({ text: y[j++], op: 'ins' });

  const b1 = merge(absorbSpaces(before));
  const a1 = merge(absorbSpaces(after));
  return { before: b1, after: a1, removed: runs(b1, 'del'), added: runs(a1, 'ins') };
}

/** Valeur courte (date, e-mail, nombre) : remplacée en bloc. */
export function block(a: string, b: string): WordDiff {
  return {
    before: a ? [{ text: a, op: 'del' }] : [],
    after: b ? [{ text: b, op: 'ins' }] : [],
    removed: a ? 1 : 0,
    added: b ? 1 : 0,
  };
}

/** Un espace entre deux mots modifiés appartient à la modification : le surlignage reste continu. */
function absorbSpaces(tokens: DiffToken[]): DiffToken[] {
  return tokens.map((t, k) => {
    if (t.op !== 'same' || t.text.trim()) return t;
    const prev = tokens[k - 1]?.op;
    const next = tokens[k + 1]?.op;
    return prev && prev !== 'same' && prev === next ? { ...t, op: prev } : t;
  });
}

function merge(tokens: DiffToken[]): DiffToken[] {
  const out: DiffToken[] = [];
  for (const t of tokens) {
    const last = out[out.length - 1];
    if (last && last.op === t.op) last.text += t.text;
    else out.push({ ...t });
  }
  return out;
}

const runs = (tokens: DiffToken[], op: DiffOp) => tokens.filter(t => t.op === op && t.text.trim()).length;
