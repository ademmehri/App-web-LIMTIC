import { Params } from '@angular/router';

import { CheckResult, FileFormat } from '../models/report.model';
import { CHECK_RULE, CheckCode } from './report-checks.config';
import { SUMMARY_LINES } from './report-sections.config';

/** CIN en clair : réservé au directeur et au super-administrateur (Y-6). */
export const canSeeCin = (role: string | null) => role === 'admin' || role === 'director';

/** « •••• 1234 » ; vide sans CIN. */
export const maskCin = (v: string | null | undefined) => (v ? `•••• ${v.trim().slice(-4)}` : '');

export const FORMAT_META: Record<FileFormat, { label: string; long: string; ext: string }> = {
  DOCX: { label: 'Word', long: 'Word (.docx, conforme au modèle)', ext: 'docx' },
  PDF: { label: 'PDF', long: 'PDF', ext: 'pdf' },
  XLSX: { label: 'Excel', long: 'Excel (un onglet par tableau)', ext: 'xlsx' },
  ZIP: { label: 'ZIP', long: 'Archive ZIP (tous les fichiers)', ext: 'zip' },
};

export const FORMAT_ORDER: FileFormat[] = ['DOCX', 'PDF', 'XLSX', 'ZIP'];

/** Destination du bouton « Corriger » d'un contrôle. */
export function correctionTarget(r: CheckResult, year: number): { link: (string | number)[]; query: Params | null; fragment?: string } {
  const rule = CHECK_RULE.get(r.code as CheckCode)!;
  const base = ['/admin/rapport', year];
  const ids = r.elements.map(e => e.ligne).filter((x): x is string => !!x);
  switch (rule.cible) {
    case 'parametres': return { link: ['/admin/parametres', 'general'], query: null };
    case 'validation': return { link: [...base, 'validation'], query: { rubrique: r.section } };
    case 'recapitulatif': {
      const line = SUMMARY_LINES.find(l => l.section === r.section);
      return { link: [...base, 'recapitulatif'], query: null, fragment: line ? `ligne-${line.code}` : undefined };
    }
    case 'rubrique': return { link: [...base, 'formulaires', r.section], query: null };
    case 'lignes':
      if (ids.length === 1) return { link: [...base, 'formulaires', r.section], query: { ligne: ids[0] } };
      return { link: [...base, 'formulaires', r.section], query: ids.length ? { lignes: ids.join(',') } : null };
  }
}
