import { Deliverable, ProjectStatus, ResearchProject, WorkPackage } from '../../models/project.model';
import { fullName, team } from '../../projects/project-utils';
import { normalize } from '../../researchers/researcher-labels';
import { PillTone } from '../ui/status-pill/status-pill';

export const STATUS_TONE: Record<ProjectStatus, PillTone> = { EN_COURS: 'forest', A_VENIR: 'teal', TERMINE: 'neutral', SUSPENDU: 'warning' };

/** Validation par l'administration ; un projet sans statut (antérieur) est publié. */
export type ValidationKey = 'SOUMIS' | 'BROUILLON' | 'VALIDE';
export const validationOf = (p: ResearchProject): ValidationKey =>
  p.validation === 'SOUMIS' ? 'SOUMIS' : p.validation === 'BROUILLON' ? 'BROUILLON' : 'VALIDE';
export const VALIDATION_LABEL: Record<ValidationKey, string> = { SOUMIS: 'À valider', BROUILLON: 'Rejeté', VALIDE: 'Publié' };
export const VALIDATION_TONE: Record<ValidationKey, PillTone> = { SOUMIS: 'warning', BROUILLON: 'danger', VALIDE: 'success' };
export const isPublished = (p: ResearchProject) => validationOf(p) === 'VALIDE';

/** Livrable avec son lot de travail (tableau, Kanban, calendrier). */
export type DeliverableRow = Deliverable & { lot: WorkPackage };

/**
 * Le compte connecté peut modifier ce projet : d'après le serveur (`modifiable` : auteur, coordinateur ou membre),
 * sinon s'il figure dans l'équipe (coordinateur ou membre). `me` est normalisé.
 */
export function isMine(p: ResearchProject, me: string): boolean {
  if (p.modifiable != null) return p.modifiable;
  return !!me && team(p).some(m => normalize(fullName(m)) === me);
}

const DUE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
/** « 25 mars 2026 » */
export const dueLabel = (iso: string) => DUE.format(new Date(`${iso}T00:00:00`));
