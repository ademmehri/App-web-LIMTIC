import { ParamMap } from '@angular/router';
import { Supervision, SupervisionPerson } from '../../models/researcher.model';

export type SupervisionView = 'colonnes' | 'frise';
export type TypeFilter = '' | 'these' | 'mastere';
export type RoleFilter = '' | 'directeur' | 'co';

/** Filtres de l'onglet, portés par l'URL (&vue=&type=&role=&annee=). */
export interface SupervisionFilters {
  vue: SupervisionView;
  type: TypeFilter;
  role: RoleFilter;
  annee: number | null;
}

export function parseSupervisionFilters(p: ParamMap): SupervisionFilters {
  const type = p.get('type');
  const role = p.get('role');
  const annee = Number(p.get('annee'));
  return {
    vue: p.get('vue') === 'frise' ? 'frise' : 'colonnes',
    type: type === 'these' || type === 'mastere' ? type : '',
    role: role === 'directeur' || role === 'co' ? role : '',
    annee: Number.isInteger(annee) && annee > 1900 ? annee : null,
  };
}

/** Les abandons ne sont pas présentés publiquement. */
export function visibleSupervisions(list: Supervision[]): Supervision[] {
  return list.filter(s => s.statut !== 'ABANDONNE');
}

export function applySupervisionFilters(list: Supervision[], f: SupervisionFilters): Supervision[] {
  return list.filter(s =>
    (!f.type || (f.type === 'these' ? s.type === 'THESE' : s.type === 'MASTERE'))
    && (!f.role || (f.role === 'directeur' ? s.role === 'DIRECTEUR' : s.role === 'CO_ENCADRANT'))
    && (!f.annee || s.anneePremiereInscription === f.annee));
}

/** Durée prévue d'un encadrement, en années. */
export const PLANNED_YEARS: Record<Supervision['type'], number> = { THESE: 3, MASTERE: 2 };

export const TYPE_LABEL: Record<Supervision['type'], string> = { THESE: 'Thèse', MASTERE: 'Mastère' };
export const ROLE_LABEL: Record<Supervision['role'], string> = { DIRECTEUR: 'Directeur', CO_ENCADRANT: 'Co-encadrant' };

export function fullName(p: SupervisionPerson): string {
  return `${p.prenom} ${p.nom}`.trim();
}

/** Fiche de l'étudiant, sinon sa page chercheur s'il a rejoint le laboratoire. */
export function studentLink(s: Supervision): string[] | null {
  if (s.ficheSlug) return [s.type === 'THESE' ? '/laboratoire/doctorants' : '/laboratoire/masteriens', s.ficheSlug];
  return s.etudiant.slug ? ['/chercheurs', s.etudiant.slug] : null;
}

/** Date de début : date d'inscription, sinon 1er octobre de l'année universitaire. */
export function startDate(s: Supervision): Date {
  return s.dateInscription ? new Date(s.dateInscription) : new Date(s.anneePremiereInscription, 9, 1);
}

export function endDate(s: Supervision, today: Date): Date {
  return s.statut === 'SOUTENU' && s.dateSoutenance ? new Date(s.dateSoutenance) : today;
}

/** « 12/06/2025 » */
export function formatDateFr(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d ? `${d}/${m}/${y}` : y;
}

export interface Progress {
  /** 0–100 */
  value: number;
  /** Avancement déclaré par l'API, ou durée écoulée par rapport à la durée prévue. */
  label: 'Avancement' | 'Durée écoulée';
  /** Durée prévue dépassée (uniquement pour la durée écoulée). */
  overdue: boolean;
}

export function progressOf(s: Supervision, today: Date): Progress {
  if (s.statut === 'SOUTENU') return { value: 100, label: 'Avancement', overdue: false };
  if (typeof s.avancement === 'number') {
    return { value: Math.max(0, Math.min(100, Math.round(s.avancement))), label: 'Avancement', overdue: false };
  }
  const elapsed = (today.getTime() - startDate(s).getTime()) / (365.25 * 24 * 3600 * 1000);
  const ratio = elapsed / PLANNED_YEARS[s.type];
  return { value: Math.max(0, Math.min(100, Math.round(ratio * 100))), label: 'Durée écoulée', overdue: ratio > 1 };
}

/** Échéance : soutenance prévue (API) ou fin théorique selon la durée prévue. */
export function deadlineOf(s: Supervision): { year: number; official: boolean } {
  if (s.anneeSoutenancePrevue) return { year: s.anneeSoutenancePrevue, official: true };
  return { year: startDate(s).getFullYear() + PLANNED_YEARS[s.type], official: false };
}

/** Phrase complète pour les infobulles et lecteurs d'écran. */
export function describe(s: Supervision): string {
  const parts = [
    `${TYPE_LABEL[s.type]} de ${fullName(s.etudiant)}`,
    s.sujet,
    `${ROLE_LABEL[s.role]}`,
    `inscription en ${s.anneePremiereInscription}`,
    s.statut === 'SOUTENU' && s.dateSoutenance
      ? `soutenue le ${formatDateFr(s.dateSoutenance)}${s.mention ? `, mention ${s.mention}` : ''}`
      : 'en cours',
  ];
  if (s.coEncadrants.length) parts.push(`avec ${s.coEncadrants.map(fullName).join(', ')}`);
  return parts.join(' — ');
}
