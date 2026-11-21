/**
 * Pages légales gérées depuis l'administration (Paramètres › Pages légales).
 * GET /api/pages-legales/{code} (public), PUT /api/admin/pages-legales/{code} (docs/backend-todo.md, Y-16).
 * Une page au statut BROUILLON n'est jamais renvoyée avec son contenu par l'endpoint public.
 */
export type LegalCode = 'confidentialite' | 'mentions-legales';

export type LegalStatus = 'BROUILLON' | 'PUBLIEE';

/** Pictogrammes proposés pour les points « En bref » (sous-ensemble du jeu d'icônes du site). */
export type LegalIcon = 'ban' | 'shield' | 'eyeOff' | 'trash' | 'lock' | 'user' | 'building' | 'file' | 'globe' | 'info' | 'mail' | 'check';

export interface LegalHighlight {
  icone: LegalIcon;
  texte: string;
}

export interface LegalVersion {
  /** ISO 8601. */
  date: string;
  resume: string;
  auteur: string | null;
}

export interface LegalDocument {
  code: LegalCode;
  titre: string;
  introduction: string;
  enBref: LegalHighlight[];
  /**
   * HTML (h2 / h3 pour le sommaire). Marqueurs remplacés à l'affichage : [[laboratoire]], [[email]],
   * [[adresse]], [[directeur]], [[hebergeur]], [[declaration-inpdp]] ; un paragraphe [[donnees]] insère le
   * tableau des données collectées.
   */
  contenu: string;
  statut: LegalStatus;
  /** Date de la dernière publication (automatique). */
  dateMiseAJour: string | null;
  versions: LegalVersion[];
}

/** Durées de conservation qui ne sont pas encore fixées dans les paramètres du site. */
export type RetentionKey = 'comptes' | 'membres' | 'journal';

/** Champs à compléter par le laboratoire, communs aux deux pages. */
export interface LegalComplements {
  hebergeur: string | null;
  /** Numéro ou date de la déclaration à l'INPDP ; `null` tant qu'elle n'est pas confirmée. */
  declarationInpdp: string | null;
  durees: Record<RetentionKey, string | null>;
}

export interface LegalBundle {
  page: LegalDocument;
  complements: LegalComplements;
}

/** Corps de PUT /api/admin/pages-legales/{code}. */
export interface LegalPageUpdate {
  introduction: string;
  enBref: LegalHighlight[];
  contenu: string;
  statut: LegalStatus;
  /** Résumé ajouté à l'historique des versions (obligatoire à la publication). */
  resume: string;
}
