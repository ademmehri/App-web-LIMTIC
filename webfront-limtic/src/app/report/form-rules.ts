import { CampaignStatus, RecordState, SectionRow } from '../models/report.model';
import { CampaignRights, CampaignRole, moveTo } from './campaign-rules';

/** Actions possibles sur une ligne d'une rubrique, selon le rôle, l'étape de la campagne et l'état de la ligne. */
export interface RowPermissions {
  /** Modifier (rubriques propres au rapport) ; une ligne validée repasse « Soumis ». */
  edit: boolean;
  submit: boolean;
  /** Retirer une ligne soumise (retour en brouillon), par son auteur. */
  withdraw: boolean;
  validate: boolean;
  reject: boolean;
  remove: boolean;
  /** Ligne saisie par le compte connecté : il ne peut pas la valider lui-même (sauf super-administrateur). */
  selfBlocked: boolean;
}

const NONE: RowPermissions = { edit: false, submit: false, withdraw: false, validate: false, reject: false, remove: false, selfBlocked: false };

/**
 * Règles :
 * - campagne en préparation ou clôturée, ligne verrouillée, année passée : lecture seule ;
 * - modifier : son auteur ou un validateur, en brouillon, rejetée ou validée (pendant la revue : rejetée seulement) ;
 * - soumettre et valider / rejeter : règles de `moveTo` ;
 * - retirer : l'auteur, tant que la ligne est soumise et que la saisie est ouverte ;
 * - supprimer : rubriques propres au rapport, son auteur ou un validateur, en brouillon ou rejetée ;
 * - nul ne valide sa propre ligne, sauf le super-administrateur.
 */
export function rowPermissions(
  row: Pick<SectionRow, 'etat' | 'mienne'>, rights: CampaignRights, role: CampaignRole, status: CampaignStatus, readOnly: boolean, linked: boolean,
): RowPermissions {
  if (readOnly || status === 'PREPARATION' || status === 'CLOTUREE' || row.etat === 'VERROUILLE') return NONE;
  const owner = row.mienne || rights.validate;
  const editable: RecordState[] = status === 'REVUE' ? ['REJETE'] : ['BROUILLON', 'REJETE', 'VALIDE'];
  const selfBlocked = row.mienne && role !== 'super-admin' && row.etat === 'SOUMIS';
  const canJudge = !selfBlocked;
  return {
    edit: !linked && owner && editable.includes(row.etat),
    submit: moveTo(row, 'SOUMIS', rights, status, readOnly) === 'submit',
    withdraw: row.mienne && row.etat === 'SOUMIS' && status === 'SAISIE',
    validate: canJudge && moveTo(row, 'VALIDE', rights, status, readOnly) === 'validate',
    reject: canJudge && moveTo(row, 'REJETE', rights, status, readOnly) === 'reject',
    remove: !linked && owner && (row.etat === 'BROUILLON' || row.etat === 'REJETE'),
    selfBlocked: selfBlocked && rights.validate,
  };
}
