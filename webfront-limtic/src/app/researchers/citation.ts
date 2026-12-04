import { ResearcherPublication } from '../models/researcher.model';
import { normalize, yearOf } from './researcher-labels';

const BIBTEX_TYPE: Record<ResearcherPublication['type'], string> = {
  REVUE: 'article',
  CONFERENCE_INTERNATIONALE: 'inproceedings',
  CONFERENCE_NATIONALE: 'inproceedings',
  CHAPITRE: 'incollection',
  OUVRAGE: 'book',
  RAPPORT: 'techreport',
};

const VENUE_FIELD: Record<ResearcherPublication['type'], string> = {
  REVUE: 'journal',
  CONFERENCE_INTERNATIONALE: 'booktitle',
  CONFERENCE_NATIONALE: 'booktitle',
  CHAPITRE: 'booktitle',
  OUVRAGE: 'publisher',
  RAPPORT: 'institution',
};

const escapeBib = (s: string) => s.replace(/([{}])/g, '\\$1');

function citeKey(p: ResearcherPublication): string {
  const first = p.auteurs[0];
  const name = first ? normalize(first.nom).replace(/[^a-z]/g, '') : 'limtic';
  const word = normalize(p.titre).split(/[^a-z]+/).find(w => w.length > 3) ?? 'publication';
  return `${name}${yearOf(p.date)}${word}`;
}

export function toBibtex(p: ResearcherPublication): string {
  const fields: [string, string | null][] = [
    ['title', `{${escapeBib(p.titre)}}`],
    ['author', p.auteurs.map(a => `${a.nom}, ${a.prenom}`).join(' and ')],
    [VENUE_FIELD[p.type], p.venue],
    ['year', String(yearOf(p.date))],
    ['doi', p.doi],
  ];
  const body = fields
    .filter((f): f is [string, string] => !!f[1])
    .map(([k, v]) => `  ${k} = {${k === 'title' ? v : escapeBib(v)}}`)
    .join(',\n');
  return `@${BIBTEX_TYPE[p.type]}{${citeKey(p)},\n${body}\n}`;
}

export function toBibtexFile(list: ResearcherPublication[]): string {
  return list.map(toBibtex).join('\n\n') + '\n';
}

/** Style APA 7 simplifié : « Nom, P., & Nom, P. (2024). Titre. Revue. https://doi.org/… » */
export function toApa(p: ResearcherPublication): string {
  const names = p.auteurs.map(a => `${a.nom}, ${a.prenom.charAt(0)}.`);
  const authors = names.length > 1
    ? `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}`
    : names[0] ?? '';
  const venue = p.venue ? ` ${p.venue}.` : '';
  const doi = p.doi ? ` https://doi.org/${p.doi}` : '';
  return `${authors} (${yearOf(p.date)}). ${p.titre}.${venue}${doi}`.trim();
}
