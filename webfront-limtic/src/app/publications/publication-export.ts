import { PublicationResponse } from '../models/publication.model';
import { ResearcherPublication } from '../models/researcher.model';
import { publicationTypeLabel, yearOf } from '../researchers/researcher-labels';
import { toBibtexFile } from '../researchers/citation';
import { formatCitation } from './citation-formats';
import { TYPE_LABELS } from '../services/publication-search.service';

export type ExportFormat = 'bibtex' | 'csv';

/** Ligne commune aux deux sources (résultats de recherche, publications d'un chercheur). */
interface ExportRow {
  titre: string;
  auteurs: string;
  annee: string;
  type: string;
  venue: string;
  classement: string;
  doi: string;
  axe: string;
  motsCles: string;
}

const HEADERS = ['Titre', 'Auteurs', 'Année', 'Type', 'Revue ou conférence', 'Classement', 'DOI', 'Axe', 'Mots-clés'];
const KEYS: (keyof ExportRow)[] = ['titre', 'auteurs', 'annee', 'type', 'venue', 'classement', 'doi', 'axe', 'motsCles'];

function rankingText(c: { systeme: string; niveau: string } | null | undefined): string {
  if (!c) return '';
  return c.systeme === 'CORE' ? `CORE ${c.niveau}` : `${c.niveau} (Scimago)`;
}

function fromSearch(p: PublicationResponse): ExportRow {
  return {
    titre: p.titre ?? '',
    auteurs: p.auteurNomComplet ?? '',
    annee: String(p.anneePublication ?? ''),
    type: p.type ? TYPE_LABELS[p.type] ?? p.type : '',
    venue: p.venue ?? '',
    classement: rankingText(p.classement),
    doi: p.doi ?? '',
    axe: (p.axes ?? []).map(a => a.nom).join(', '),
    motsCles: (p.motsCles ?? []).join(', '),
  };
}

function fromResearcher(p: ResearcherPublication): ExportRow {
  return {
    titre: p.titre,
    auteurs: p.auteurs.map(a => `${a.prenom} ${a.nom}`.trim()).join(', '),
    annee: String(yearOf(p.date)),
    type: publicationTypeLabel(p.type),
    venue: p.venue ?? '',
    classement: rankingText(p.classement),
    doi: p.doi ?? '',
    axe: (p.axes ?? []).map(a => a.nom).join(', '),
    motsCles: p.motsCles.join(', '),
  };
}

/** CSV « ; », chaque champ entre guillemets, BOM UTF-8 pour Excel. */
function toCsv(rows: ExportRow[]): string {
  const cell = (v: string) => `"${v.replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
  const lines = [HEADERS.map(cell).join(';'), ...rows.map(r => KEYS.map(k => cell(r[k])).join(';'))];
  return '﻿' + lines.join('\r\n') + '\r\n';
}

/** « LIMTIC_publications_2026-11-19.bib » */
export function exportFilename(format: ExportFormat, date = new Date()): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' }).format(date);
  return `LIMTIC_publications_${day}.${format === 'bibtex' ? 'bib' : 'csv'}`;
}

export const EXPORT_MIME: Record<ExportFormat, string> = { bibtex: 'application/x-bibtex', csv: 'text/csv' };

export function exportSearchResults(list: PublicationResponse[], format: ExportFormat): string {
  if (format === 'csv') return toCsv(list.map(fromSearch));
  return list.map(p => formatCitation(p, 'bibtex')).join('\n\n') + '\n';
}

export function exportResearcherPublications(list: ResearcherPublication[], format: ExportFormat): string {
  return format === 'csv' ? toCsv(list.map(fromResearcher)) : toBibtexFile(list);
}
