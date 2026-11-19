import { PublicationResponse } from '../models/publication.model';
import { PublicationType, ResearcherPublication } from '../models/researcher.model';
import { toApa, toBibtex } from '../researchers/citation';
import { splitName } from './author-match';

export type CitationFormat = 'apa' | 'ieee' | 'bibtex';

export const CITATION_FORMATS: { value: CitationFormat; label: string }[] = [
  { value: 'apa', label: 'APA' },
  { value: 'ieee', label: 'IEEE' },
  { value: 'bibtex', label: 'BibTeX' },
];

/** Adapte une publication de l'API au format des fonctions de citation communes. */
function asCitable(p: PublicationResponse): ResearcherPublication {
  const type: PublicationType = p.type === 'THESE' || !p.type ? 'RAPPORT' : p.type;
  const { prenom, nom } = splitName(p.auteurNomComplet);
  return {
    id: p.id,
    titre: p.titre,
    type,
    venue: p.venue ?? null,
    date: String(p.anneePublication),
    classement: null,
    auteurs: [{ prenom, nom, slug: null, photoUrl: null }],
    doi: p.doi || null,
    pdfUrl: null,
    motsCles: p.motsCles ?? [],
  };
}

function toIeee(p: PublicationResponse): string {
  const { prenom, nom } = splitName(p.auteurNomComplet);
  const author = [prenom.split(/[\s-]+/).filter(Boolean).map(x => `${x[0]}.`).join(' '), nom].filter(Boolean).join(' ');
  const venue = p.venue ? ` ${p.venue},` : '';
  const doi = p.doi ? ` doi: ${p.doi}.` : '';
  return `${author}, “${p.titre},”${venue} ${p.anneePublication}.${doi}`.replace(/\s+/g, ' ').trim();
}

export function formatCitation(p: PublicationResponse, format: CitationFormat): string {
  if (format === 'ieee') return toIeee(p);
  return format === 'bibtex' ? toBibtex(asCitable(p)) : toApa(asCitable(p));
}
