import { sanitizeArticle } from '../news/news-rich-text';

/** Valeurs des marqueurs [[…]] du contenu. `null` : valeur à compléter par le laboratoire. */
export type LegalValues = Record<'laboratoire' | 'email' | 'adresse' | 'directeur' | 'hebergeur' | 'declaration-inpdp', string | null>;

export const LEGAL_TOKENS: (keyof LegalValues)[] = ['laboratoire', 'email', 'adresse', 'directeur', 'hebergeur', 'declaration-inpdp'];

const DATA_TOKEN = /<p>\s*\[\[donnees\]\]\s*<\/p>/;
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Remplace les marqueurs dans un texte brut (points « En bref »). */
export function fillText(text: string, values: LegalValues, missing: string): string {
  return text.replace(/\[\[([a-z-]+)\]\]/g, (m, key: string) =>
    key in values ? values[key as keyof LegalValues] ?? missing : m);
}

/**
 * Contenu nettoyé, marqueurs remplacés, découpé autour du tableau des données (`[[donnees]]`).
 * Une valeur absente devient `<mark>` (« à compléter » dans l'administration, « à préciser » sur le site).
 */
export function renderLegal(html: string, values: LegalValues, missing: string): { before: string; after: string | null } {
  const clean = sanitizeArticle(html).replace(/\[\[([a-z-]+)\]\]/g, (m, key: string) => {
    if (!(key in values)) return m;
    const v = values[key as keyof LegalValues];
    if (key === 'email' && v) return `<a href="mailto:${escape(v)}">${escape(v)}</a>`;
    return v ? escape(v) : `<mark>${missing}</mark>`;
  });
  const match = DATA_TOKEN.exec(clean);
  if (!match) return { before: clean, after: null };
  return { before: clean.slice(0, match.index), after: clean.slice(match.index + match[0].length) };
}

/** Marqueurs utilisés par le contenu dont la valeur manque (avertissement avant publication). */
export function missingTokens(texts: string[], values: LegalValues): (keyof LegalValues)[] {
  const used = new Set(texts.flatMap(t => [...t.matchAll(/\[\[([a-z-]+)\]\]/g)].map(m => m[1])));
  return LEGAL_TOKENS.filter(k => used.has(k) && !values[k]);
}
