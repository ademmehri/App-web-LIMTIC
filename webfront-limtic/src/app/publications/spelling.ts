import { PublicationResponse } from '../models/publication.model';
import { normalizeText } from './text-utils';

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/**
 * Orthographe proche : remplace chaque mot inconnu de la requête par le mot
 * le plus proche du vocabulaire des publications (titres et mots-clés).
 * Renvoie `null` si aucune correction n'est trouvée.
 */
export function closestQuery(q: string, pubs: PublicationResponse[]): string | null {
  const vocabulary = new Set<string>();
  for (const p of pubs) {
    for (const w of normalizeText(`${p.titre} ${(p.motsCles ?? []).join(' ')}`).split(/[^a-z0-9]+/)) {
      if (w.length >= 3) vocabulary.add(w);
    }
  }
  let changed = false;
  const words = normalizeText(q).split(/\s+/).filter(Boolean).map(word => {
    if (word.length < 3 || vocabulary.has(word)) return word;
    let best = word;
    let bestScore = word.length > 5 ? 3 : 2;
    for (const v of vocabulary) {
      const d = distance(word, v);
      if (d < bestScore) {
        best = v;
        bestScore = d;
      }
    }
    if (best !== word) changed = true;
    return best;
  });
  return changed ? words.join(' ') : null;
}
