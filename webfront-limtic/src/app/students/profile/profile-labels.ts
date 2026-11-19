import {
  DocumentKind, StepType, StudentProfile, StudentType, SupervisorRole, isDoctorant,
} from '../../models/student.model';
import { byGenre, enrolledLabel, isDone, subtitleOf, yearLabel } from '../student-labels';

/** Durée prévue, en années. */
export const PLANNED_YEARS: Record<StudentType, number> = { doctorants: 3, masteriens: 2 };

/** « Thèse en cours », « Thèse soutenue », « Mastère en cours », « Diplômée ». */
export function profileStatus(s: StudentProfile): string {
  if (isDoctorant(s)) return isDone(s) ? 'Thèse soutenue' : 'Thèse en cours';
  return isDone(s) ? byGenre(s, 'Diplômée', 'Diplômé', 'Mastère obtenu') : 'Mastère en cours';
}

/** « Doctorante · 3e année · ISI, Université de Tunis El Manar » */
export function profileSubtitle(s: StudentProfile): string {
  return `${subtitleOf(s)} · ${s.etablissement}`;
}

/** Titre de la page : « Asma Belhaj — Doctorante au LIMTIC ». */
export function seoRole(s: StudentProfile): string {
  if (isDoctorant(s)) return byGenre(s, 'Doctorante', 'Doctorant', 'Thèse de doctorat');
  return byGenre(s, 'Mastérienne', 'Mastérien', 'Mastère de recherche');
}

export { enrolledLabel };

export const ROLE_LABEL: Record<SupervisorRole, string> = {
  DIRECTEUR: 'Direction de thèse',
  CO_DIRECTEUR: 'Co-direction de thèse',
  ENCADRANT: 'Encadrement du mémoire',
  CO_ENCADRANT: 'Co-encadrement',
};

export const STEP_TAG: Record<StepType, { label: string; tone: 'petrol' | 'teal' | 'green' | 'neutral' }> = {
  INSCRIPTION: { label: 'Inscription', tone: 'petrol' },
  VALIDATION_SUJET: { label: 'Sujet', tone: 'neutral' },
  PUBLICATION: { label: 'Publication', tone: 'teal' },
  PRE_SOUTENANCE: { label: 'Pré-soutenance', tone: 'neutral' },
  SOUTENANCE: { label: 'Soutenance', tone: 'green' },
};

export const DOCUMENT_LABEL: Record<DocumentKind, string> = {
  MANUSCRIT: 'Manuscrit de thèse',
  MEMOIRE: 'Mémoire',
  PRESENTATION: 'Présentation de soutenance',
  RESUME_ETENDU: 'Résumé étendu',
  AUTRE: 'Document',
};

const SIZE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** « 2,4 Mo », « 412 Ko » */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${SIZE.format(bytes / (1024 * 1024))} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

/** Début de l'année universitaire (septembre) contenant la date. */
function academicStart(d: Date): number {
  return d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
}

export interface RingState {
  /** 0–100, longueur de l'arc. */
  value: number;
  eyebrow: string;
  center: string;
  caption: string;
  title: 'Avancement' | 'Durée écoulée' | 'Soutenance';
  overdue: boolean;
  /** Texte équivalent de l'anneau. */
  label: string;
}

export function ringState(s: StudentProfile, today: Date): RingState {
  const type: StudentType = isDoctorant(s) ? 'doctorants' : 'masteriens';
  const planned = PLANNED_YEARS[type];
  if (isDone(s) && s.dateSoutenance) {
    const year = s.dateSoutenance.slice(0, 4);
    const eyebrow = type === 'doctorants' ? 'Soutenue en' : 'Soutenu en';
    const what = type === 'doctorants' ? 'Thèse soutenue' : 'Mémoire soutenu';
    return { value: 100, eyebrow, center: year, caption: s.mention ? `Mention ${s.mention}` : what, title: 'Soutenance',
      overdue: false, label: `${what} en ${year}.` };
  }
  const level = isDoctorant(s) ? s.anneeThese : academicStart(today) - academicStart(new Date(s.dateInscription)) + 1;
  const levelText = yearLabel(Math.max(1, level));
  if (typeof s.avancement === 'number') {
    const value = Math.max(0, Math.min(100, Math.round(s.avancement)));
    return { value, eyebrow: 'Avancement', center: `${value} %`, caption: levelText, title: 'Avancement', overdue: false,
      label: `Avancement déclaré : ${value} %, ${levelText}.` };
  }
  const elapsed = (today.getTime() - new Date(s.dateInscription).getTime()) / (365.25 * 24 * 3600 * 1000);
  const ratio = Math.round((elapsed / planned) * 100);
  const overdue = ratio > 100;
  const caption = overdue ? `Durée prévue de ${planned} ans dépassée` : `${ratio} % des ${planned} ans prévus`;
  const eyebrow = type === 'doctorants' ? 'Année de thèse' : 'Année de mastère';
  const detail = overdue ? `durée prévue de ${planned} ans dépassée` : caption;
  return { value: Math.max(0, Math.min(100, ratio)), eyebrow, center: levelText, caption,
    title: 'Durée écoulée', overdue, label: `Durée écoulée depuis l’inscription : ${levelText}, ${detail}.` };
}
