import { PublicationResponse } from '../models/publication.model';
import { ResearcherPublication } from '../models/researcher.model';
import { toApa, toBibtex } from '../researchers/citation';
import { authorsOf, toResearcherPublication } from '../services/api/publications.api';

export type CitationFormat = 'apa' | 'ieee' | 'bibtex';

export const CITATION_FORMATS: { value: CitationFormat; label: string }[] = [
  { value: 'apa', label: 'APA' },
  { value: 'ieee', label: 'IEEE' },
  { value: 'bibtex', label: 'BibTeX' },
];

/** Adapte une publication de l'API au format des fonctions de citation communes (tous les auteurs, dans l'ordre). */
function asCitable(p: PublicationResponse): ResearcherPublication {
  return { ...toResearcherPublication(p), date: String(p.anneePublication) };
}

function toIeee(p: PublicationResponse): string {
  const author = authorsOf(p)
    .map(({ prenom, nom }) => [prenom.split(/[\s-]+/).filter(Boolean).map(x => `${x[0]}.`).join(' '), nom].filter(Boolean).join(' '))
    .join(', ');
  const venue = p.venue ? ` ${p.venue},` : '';
  const doi = p.doi ? ` doi: ${p.doi}.` : '';
  return `${author}, “${p.titre},”${venue} ${p.anneePublication}.${doi}`.replace(/\s+/g, ' ').trim();
}

export function formatCitation(p: PublicationResponse, format: CitationFormat): string {
  if (format === 'ieee') return toIeee(p);
  return format === 'bibtex' ? toBibtex(asCitable(p)) : toApa(asCitable(p));
}
