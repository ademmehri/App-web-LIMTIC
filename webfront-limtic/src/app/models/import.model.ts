/**
 * Import de données (assistant `/admin/import`).
 * Le navigateur lit le fichier pour l'aperçu et un premier contrôle ; le serveur fait la validation
 * finale (POST …/verification) puis l'import (POST /api/import/{type}, tâche suivie par GET /api/import/taches/{id}).
 */
export type ImportTarget = 'chercheurs' | 'doctorants' | 'masteriens' | 'cadres' | 'publications' | 'evenements' | 'projets';

/** `rapport` : classeur Excel du rapport d'activité, une feuille par type de données. */
export type ImportType = ImportTarget | 'rapport';

export type DateFormat = 'JJ/MM/AAAA' | 'AAAA-MM-JJ' | 'MM/JJ/AAAA' | 'JJ-MM-AAAA' | 'JJ.MM.AAAA';

/** Une ligne du fichier, valeurs déjà normalisées (dates en AAAA-MM-JJ, listes séparées par « | »). */
export interface ImportRowPayload {
  /** Numéro de ligne dans le fichier d'origine (en-tête compris). */
  ligne: number;
  valeurs: Record<string, string>;
}

export interface ImportTablePayload {
  type: ImportTarget;
  /** Feuille Excel d'origine, `null` pour un CSV. */
  feuille: string | null;
  /** Champ du site → en-tête de colonne du fichier. */
  associations: Record<string, string>;
  lignes: ImportRowPayload[];
}

/** Corps de POST /api/import/{type}/verification et POST /api/import/{type}. */
export interface ImportRequest {
  fichier: string;
  mettreAJour: boolean;
  tableaux: ImportTablePayload[];
  /** Import seulement : lignes à écarter (erreurs non corrigées). */
  lignesIgnorees?: { type: ImportTarget; ligne: number }[];
}

export type ImportIssueLevel = 'ERREUR' | 'AVERTISSEMENT';

export interface ImportIssue {
  type: ImportTarget;
  ligne: number;
  champ: string;
  valeur: string;
  niveau: ImportIssueLevel;
  message: string;
}

/** Réponse de POST /api/import/{type}/verification. */
export interface ImportVerification {
  lignesLues: number;
  pretes: number;
  avertissements: number;
  erreurs: number;
  problemes: ImportIssue[];
}

export interface ImportRejection {
  type: ImportTarget;
  ligne: number;
  message: string;
}

export interface ImportSummary {
  importId: number;
  creees: number;
  misesAJour: number;
  rejetees: number;
  rejets: ImportRejection[];
  /** Lignes écartées à la vérification (erreurs ignorées par l'utilisateur), ni importées ni rejetées par le serveur. */
  ignorees?: { type: ImportTarget; ligne: number }[];
  /** Statut donné aux fiches : `VALIDE` (administration) ou `BROUILLON` (chercheur). */
  statutFiches: 'BROUILLON' | 'VALIDE';
  /** ISO : l'import peut être annulé jusqu'à cette date (24 h), `null` sinon. */
  annulableJusqua: string | null;
}

/** GET /api/import/taches/{id} */
export interface ImportTask {
  id: string;
  statut: 'EN_COURS' | 'TERMINEE' | 'ECHEC';
  /** 0 à 100. */
  progression: number;
  traitees: number;
  total: number;
  compteRendu: ImportSummary | null;
  message?: string | null;
}
