/**
 * Rapport d'activité annuel (Partie 2 du cahier des charges) : campagne, avancement des 18 rubriques
 * (F1 à F18), contrôles, récapitulatif calculé, tâches et versions générées.
 * Endpoints : /api/report/… (docs/backend-todo.md, Y-17). Aucun chiffre n'est calculé sans données :
 * une valeur indisponible vaut `null` et s'affiche « — ».
 */
export type CampaignStatus = 'PREPARATION' | 'SAISIE' | 'REVUE' | 'CLOTUREE';

export interface ReportCampaign {
  annee: number;
  statut: CampaignStatus;
  /** Dates ISO (AAAA-MM-JJ) ; `null` tant qu'elles ne sont pas fixées. */
  ouverture: string | null;
  finSaisie: string | null;
  /** Date d'arrêté du budget (F18). */
  arreteBudget: string | null;
  cloture: string | null;
  /** Campagne clôturée : aucune modification possible sans réouverture motivée. */
  verrouillee: boolean;
}

export type SectionCode =
  | 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6' | 'F7' | 'F8' | 'F9'
  | 'F10' | 'F11' | 'F12' | 'F13' | 'F14' | 'F15' | 'F16' | 'F17' | 'F18';

export type SectionState = 'NON_COMMENCEE' | 'EN_COURS' | 'A_VALIDER' | 'COMPLETE' | 'NEANT';

export interface SectionOwner {
  nom: string;
  /** Fiche chercheur, si le responsable en a une. */
  slug: string | null;
}

/** GET /api/report/{year}/progress — compteurs d'une rubrique. */
export interface SectionProgress {
  code: SectionCode;
  total: number;
  validees: number;
  soumises: number;
  brouillons: number;
  rejetees: number;
  /** Marquée « Néant » par un administrateur (aucun élément cette année). */
  neant: boolean;
  responsable: SectionOwner | null;
  /** Lignes du compte connecté dans la rubrique (filtre « Mes rubriques » d'un chercheur). */
  mesLignes: number;
  miseAJour: string | null;
}

export interface ReportProgress {
  annee: number;
  sections: SectionProgress[];
}

/** GET /api/report/{year}/checks */
export interface ReportChecks {
  bloquants: number;
  avertissements: number;
}

/** GET /api/report/{year}/activity — une entrée par semaine depuis l'ouverture. */
export interface ActivityWeek {
  /** Numéro de semaine depuis l'ouverture (1, 2, …). */
  semaine: number;
  /** Lundi de la semaine, AAAA-MM-JJ. */
  debut: string;
  saisies: number;
  validations: number;
}

export type SummaryKey =
  | 'corpsA' | 'corpsB' | 'doctorants' | 'cadres' | 'masteriens' | 'publications' | 'chapitres'
  | 'theses' | 'masteres' | 'seminaires' | 'conventions' | 'projets';

/** GET /api/report/{year}/summary */
export interface ReportSummary {
  annee: number;
  valeurs: Record<SummaryKey, number | null>;
  /** Mêmes indicateurs pour l'année précédente (rapport importé ou clôturé), sinon `null`. */
  precedent: Record<SummaryKey, number | null> | null;
  /** `serveur` : calcul de référence ; `apercu` : calcul provisoire du navigateur. */
  source: 'serveur' | 'apercu';
}

export type TaskTab = 'mes-rubriques' | 'a-valider' | 'controles' | 'rejets';

/** GET /api/report/{year}/tasks?role= */
export interface ReportTask {
  id: string;
  tab: TaskTab;
  section: SectionCode;
  /** « Doctorant : S. Ben Ali ». */
  element: string;
  etat: 'BROUILLON' | 'SOUMIS' | 'REJETE' | 'ERREUR' | 'AVERTISSEMENT';
  date: string;
  motif: string | null;
  proprietaire: string | null;
}

export type ReportFormat = 'DOCX' | 'PDF' | 'XLSX';

/** GET /api/report/{year}/versions */
export interface ReportVersion {
  id: number;
  nom: string;
  nature: 'PROVISOIRE' | 'FINALE';
  formats: ReportFormat[];
  date: string;
  auteur: string;
  etat: 'PRETE' | 'EN_COURS' | 'ECHEC';
  telechargements: number;
}

/** Activité récente liée au rapport (saisie, validation, rejet, génération). */
export interface ReportEvent {
  id: string;
  type: 'SAISIE' | 'VALIDATION' | 'REJET' | 'GENERATION' | 'CAMPAGNE';
  libelle: string;
  auteur: string;
  date: string;
}

/** POST /api/report/{year}/reminders */
export interface ReminderRequest {
  destinataires: string[];
  message: string;
}
