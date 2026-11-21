/**
 * Journal d'audit (lecture seule) : GET /api/admin/audit, /recent, /{id}, /export, /utilisateurs.
 * Le back ne journalise jamais de mot de passe, masque le CIN (« •••• 1234 ») et n'envoie
 * `ip`, `navigateur` et `systeme` qu'à l'administrateur.
 */
export type AuditAction =
  | 'CREATION' | 'MODIFICATION' | 'SUPPRESSION' | 'VALIDATION' | 'REJET' | 'CONNEXION'
  | 'EXPORT' | 'TELECHARGEMENT' | 'IMPORT' | 'RAPPORT';

export type AuditEntity =
  | 'CHERCHEUR' | 'DOCTORANT' | 'MASTERIEN' | 'CADRE' | 'PUBLICATION' | 'EVENEMENT'
  | 'PROJET' | 'AXE' | 'COMPTE' | 'RAPPORT' | 'PARAMETRES' | 'ACTUALITE' | 'MESSAGE';

export type AuditOrigin = 'BACK_OFFICE' | 'IMPORT' | 'SYSTEME';

export type AuditRole = 'ADMIN' | 'DIRECTEUR' | 'CHERCHEUR' | 'SYSTEME';

export interface AuditEntry {
  id: number;
  action: AuditAction;
  entite: AuditEntity;
  /** Libellé lisible de l'élément au moment de l'action (titre, nom…). */
  libelle: string;
  /** Nom complet de l'utilisateur. */
  auteur: string;
  /** ISO 8601. */
  date: string;
  /** Identifiant de l'événement (UUID). */
  uid?: string;
  /** Identifiant de l'élément ; `null` s'il n'existe plus. */
  entiteId?: number | string | null;
  email?: string | null;
  photoUrl?: string | null;
  role?: AuditRole;
  origine?: AuditOrigin;
  motif?: string | null;
  /** Import : nom du fichier et nombre de lignes. */
  fichier?: string | null;
  lignes?: number | null;
  /** Administrateur uniquement. */
  ip?: string | null;
  navigateur?: string | null;
  systeme?: string | null;
}

export interface AuditPage {
  items: AuditEntry[];
  total: number;
  page: number;
  taille: number;
}

/** Paramètres de GET /api/admin/audit (et /export, sans pagination). */
export interface AuditQuery {
  q: string;
  action: string;
  type: string;
  utilisateur: string;
  role: string;
  /** Élément précis : `TYPE:id`. */
  element: string;
  /** Bornes incluses : date AAAA-MM-JJ (jour à Tunis) ou date-heure ISO 8601. */
  du: string;
  au: string;
  /** `date` ou `-date`. */
  tri: string;
  page: number;
  taille: number;
}

export interface AuditFile {
  nom: string;
  /** Octets. */
  taille?: number | null;
  url?: string | null;
}

export type AuditValue = string | number | boolean | null | string[] | AuditFile;

/** GET /api/admin/audit/{id} : l'entrée, avec l'état de l'élément avant et après l'action. */
export interface AuditDetail extends AuditEntry {
  /** Date de la version précédente (ISO), `null` à la création. */
  dateAvant: string | null;
  avant: Record<string, AuditValue> | null;
  apres: Record<string, AuditValue> | null;
}

/** GET /api/admin/audit/utilisateurs : liste du filtre « Utilisateur ». */
export interface AuditUser {
  email: string;
  nom: string;
  role: AuditRole;
}
