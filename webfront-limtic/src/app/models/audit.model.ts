/** Journal d'audit : GET /api/admin/audit?limite=&page=&taille= */
export type AuditAction = 'CREATION' | 'MODIFICATION' | 'SUPPRESSION' | 'VALIDATION' | 'REJET' | 'CONNEXION';

export type AuditEntity =
  | 'PUBLICATION' | 'CHERCHEUR' | 'DOCTORANT' | 'MASTERIEN' | 'CADRE'
  | 'COMPTE' | 'EVENEMENT' | 'ACTUALITE' | 'AXE' | 'PROJET' | 'PARAMETRES';

export interface AuditEntry {
  id: number;
  action: AuditAction;
  entite: AuditEntity;
  /** Libellé lisible de l'objet concerné (titre, nom…). */
  libelle: string;
  auteur: string;
  /** ISO 8601. */
  date: string;
}

export interface AuditPage {
  items: AuditEntry[];
  total: number;
  page: number;
  taille: number;
}
