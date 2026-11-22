import { CampaignStatus, ReportCampaign, SectionCode, SectionProgress, SectionState } from '../models/report.model';
import { SECTION_CONFIG, SECTION_GROUPS, SECTION_ORDER, SectionGroupKey } from './report-sections.config';

export type SectionGroup = SectionGroupKey;

export interface SectionDef {
  code: SectionCode;
  nom: string;
  groupe: SectionGroup;
}

/** Les 18 rubriques du rapport, dans l'ordre du document transmis à la DGRS (définies dans `report-sections.config.ts`). */
export const SECTIONS: SectionDef[] = SECTION_ORDER.map(code => {
  const c = SECTION_CONFIG.get(code)!;
  return { code, nom: c.titre, groupe: c.groupe };
});

export const SECTION_BY_CODE = new Map(SECTIONS.map(s => [s.code, s]));
export const SECTION_COUNT = SECTIONS.length;

export const GROUPS: { key: SectionGroup | ''; label: string }[] = [{ key: '', label: 'Toutes' }, ...SECTION_GROUPS];

export const STATE_LABEL: Record<SectionState, string> = {
  NON_COMMENCEE: 'Non commencée',
  EN_COURS: 'En cours',
  A_VALIDER: 'À valider',
  COMPLETE: 'Complète',
  NEANT: 'Néant',
};

export const CAMPAIGN_STEPS: { key: CampaignStatus; label: string }[] = [
  { key: 'PREPARATION', label: 'Préparation' },
  { key: 'SAISIE', label: 'Saisie ouverte' },
  { key: 'REVUE', label: 'Revue' },
  { key: 'CLOTUREE', label: 'Clôturée' },
];

/**
 * État d'une rubrique. Complète : toutes ses lignes sont validées, ou marquée « Néant » par un
 * administrateur. Une rubrique vide n'est jamais complète sans ce marquage.
 */
export function stateOf(s: SectionProgress): SectionState {
  if (s.neant) return 'NEANT';
  if (s.total === 0) return 'NON_COMMENCEE';
  if (s.validees === s.total) return 'COMPLETE';
  if (s.soumises > 0) return 'A_VALIDER';
  return 'EN_COURS';
}

export const isDone = (s: SectionProgress) => {
  const st = stateOf(s);
  return st === 'COMPLETE' || st === 'NEANT';
};

const DAY = 86_400_000;

/** Jours restants avant la fin de la saisie (négatif si dépassée), `null` sans échéance. */
export function daysLeft(c: ReportCampaign | null, now = new Date()): number | null {
  if (!c?.finSaisie) return null;
  const [y, m, d] = c.finSaisie.split('-').map(Number);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / DAY);
}

/** Rubrique en retard : saisie bientôt close (7 jours ou moins) ou dépassée, et rubrique incomplète. */
export function isLate(s: SectionProgress, c: ReportCampaign | null, now = new Date()): boolean {
  if (!c || (c.statut !== 'SAISIE' && c.statut !== 'REVUE') || isDone(s)) return false;
  const d = daysLeft(c, now);
  return d !== null && d <= 7;
}

export const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
