import { ResearcherSummary } from '../models/researcher.model';
import { normalizeText } from './text-utils';

/** Associe un nom d'auteur (« Prénom Nom » ou « Nom Prénom ») à un chercheur du LIMTIC. */
export class AuthorIndex {
  private readonly byName = new Map<string, ResearcherSummary>();

  constructor(readonly researchers: ResearcherSummary[]) {
    for (const r of researchers) {
      const p = normalizeText(r.prenom).trim();
      const n = normalizeText(r.nom).trim();
      this.byName.set(`${p} ${n}`, r);
      this.byName.set(`${n} ${p}`, r);
    }
  }

  find(name: string | null | undefined): ResearcherSummary | null {
    if (!name) return null;
    return this.byName.get(normalizeText(name).replace(/\s+/g, ' ').trim()) ?? null;
  }

  /** Chercheurs dont le nom ou un axe contient tous les termes. */
  matching(terms: string[], limit: number): ResearcherSummary[] {
    if (!terms.length) return [];
    return this.researchers
      .filter(r => {
        const text = normalizeText(`${r.prenom} ${r.nom} ${r.axes.map(a => a.nom).join(' ')}`);
        return terms.every(t => text.split(/[^a-z0-9]+/).some(w => w.startsWith(t)));
      })
      .slice(0, limit);
  }
}

/** Sépare « Prénom Nom » ; le dernier mot est pris comme nom de famille. */
export function splitName(full: string | null | undefined): { prenom: string; nom: string } {
  const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { prenom: '', nom: parts[0] ?? '' };
  return { prenom: parts.slice(0, -1).join(' '), nom: parts[parts.length - 1] };
}
