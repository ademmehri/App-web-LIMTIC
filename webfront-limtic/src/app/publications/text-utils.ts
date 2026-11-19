/** Fragments de texte à afficher, `hit` = terme recherché (mis en gras). */
export interface TextSegment {
  text: string;
  hit: boolean;
}

const STOPWORDS = new Set([
  'de', 'des', 'du', 'la', 'le', 'les', 'un', 'une', 'et', 'en', 'au', 'aux', 'pour', 'par', 'sur', 'dans',
  'the', 'of', 'and', 'for', 'in', 'on', 'to', 'a', 'an', 'with',
]);

/** Minuscules sans accents, même longueur que le texte d'origine (index alignés). */
function fold(text: string): string {
  let out = '';
  for (const ch of text) {
    const base = ch.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    out += base.length === ch.length ? base : ch.toLowerCase().slice(0, ch.length).padEnd(ch.length, ' ');
  }
  return out;
}

export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Termes significatifs d'une requête (au moins 2 caractères, mots vides retirés). */
export function queryTerms(q: string): string[] {
  const words = normalizeText(q).split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 2);
  const kept = words.filter(w => !STOPWORDS.has(w));
  return [...new Set(kept.length ? kept : words)];
}

/** Découpe `text` en fragments, les occurrences des termes étant marquées. */
export function highlight(text: string, terms: string[]): TextSegment[] {
  if (!text) return [];
  if (!terms.length) return [{ text, hit: false }];
  const folded = fold(text);
  const marks = new Array<boolean>(text.length).fill(false);
  for (const term of terms) {
    let i = folded.indexOf(term);
    while (i !== -1) {
      for (let k = i; k < i + term.length; k++) marks[k] = true;
      i = folded.indexOf(term, i + term.length);
    }
  }
  const segments: TextSegment[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = segments[segments.length - 1];
    if (last && last.hit === marks[i]) last.text += text[i];
    else segments.push({ text: text[i], hit: marks[i] });
  }
  return segments;
}

/**
 * Extrait d'environ `size` caractères centré sur la première occurrence
 * d'un terme, ou début du texte à défaut. Coupé sur des mots entiers.
 */
export function excerpt(text: string, terms: string[], size = 240): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= size) return clean;
  const folded = fold(clean);
  const hits = terms.map(t => folded.indexOf(t)).filter(i => i >= 0);
  const center = hits.length ? Math.min(...hits) : 0;
  let start = Math.max(0, center - Math.round(size / 3));
  let end = Math.min(clean.length, start + size);
  start = Math.max(0, end - size);
  if (start > 0) start = clean.indexOf(' ', start) + 1;
  if (end < clean.length) end = clean.lastIndexOf(' ', end);
  return `${start > 0 ? '… ' : ''}${clean.slice(start, end)}${end < clean.length ? ' …' : ''}`;
}

const FR_WORDS = new Set(['le', 'la', 'les', 'des', 'du', 'une', 'et', 'pour', 'dans', 'est', 'avec', 'sur', 'par', 'nous', 'cette', 'ce', 'au', 'aux', 'qui', 'que']);
const EN_WORDS = new Set(['the', 'of', 'and', 'for', 'with', 'in', 'on', 'is', 'to', 'from', 'by', 'we', 'this', 'that', 'an', 'are', 'using', 'based']);

/** Langue détectée à partir des mots courants, `null` si indécidable. */
export function detectLanguage(text: string): 'fr' | 'en' | null {
  let fr = 0;
  let en = 0;
  for (const w of normalizeText(text).split(/[^a-z']+/)) {
    if (FR_WORDS.has(w)) fr++;
    if (EN_WORDS.has(w)) en++;
  }
  if (fr === en) return null;
  return fr > en ? 'fr' : 'en';
}
