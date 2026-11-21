import { Deliverable, ProjectStatus, ResearchProject, WorkPackage } from '../../models/project.model';
import { fullName, team } from '../../projects/project-utils';
import { normalize } from '../../researchers/researcher-labels';
import { PillTone } from '../ui/status-pill/status-pill';

export const STATUS_TONE: Record<ProjectStatus, PillTone> = { EN_COURS: 'forest', A_VENIR: 'teal', TERMINE: 'neutral', SUSPENDU: 'warning' };

/** Livrable avec son lot de travail (tableau, Kanban, calendrier). */
export type DeliverableRow = Deliverable & { lot: WorkPackage };

/** Utilisateur connecté parmi l'équipe d'un projet (coordinateur ou membre). `me` est normalisé. */
export function isMine(p: ResearchProject, me: string): boolean {
  return !!me && team(p).some(m => normalize(fullName(m)) === me);
}

const DUE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
/** « 25 mars 2026 » */
export const dueLabel = (iso: string) => DUE.format(new Date(`${iso}T00:00:00`));
