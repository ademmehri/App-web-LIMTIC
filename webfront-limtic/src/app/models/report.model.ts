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
  /** Fin de la revue et clôture prévue (paramètres de la campagne). */
  finRevue: string | null;
  cloturePrevue: string | null;
  /** Date réelle de clôture. */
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
  | 'corpsA' | 'corpsB' | 'doctorants' | 'cadres' | 'masteriens' | 'publications' | 'ouvrages' | 'chapitres'
  | 'brevets' | 'obtentions' | 'habilitations' | 'theses' | 'masteres' | 'seminaires' | 'conventions' | 'projets';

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

// ── Écran « Campagne » (/admin/rapport/:annee/campagne) ──────────────

/**
 * Cycle d'un enregistrement : BROUILLON → SOUMIS → VALIDE → VERROUILLE (à la clôture).
 * Un rejet renvoie la ligne en brouillon avec un motif : état REJETE, affiché dans la colonne « Brouillon ».
 */
export type RecordState = 'BROUILLON' | 'SOUMIS' | 'VALIDE' | 'VERROUILLE' | 'REJETE';

/** GET /api/report/{year}/records — une ligne d'une rubrique F1 à F18. */
export interface ReportRecord {
  id: string;
  section: SectionCode;
  /** « Thèse : A. Trabelsi ». */
  intitule: string;
  /** Personne concernée (doctorant, enseignant-chercheur…) ; `null` pour une publication, une convention… */
  personne: { nom: string; photoUrl: string | null } | null;
  axe: string | null;
  /** Auteur de la saisie. */
  auteur: string;
  etat: RecordState;
  creeLe: string;
  soumisLe: string | null;
  valideLe: string | null;
  /** Motif du dernier rejet (état REJETE). */
  motif: string | null;
  /** Ligne saisie par le compte connecté. */
  mienne: boolean;
  validePar?: string | null;
  pieceJointe?: RecordAttachment | null;
}

export interface RecordPage {
  items: ReportRecord[];
  total: number;
  page: number;
  size: number;
}

/** Passage d'une étape à l'autre, tel qu'enregistré par le serveur (et dans le journal d'audit). */
export interface CampaignMilestone {
  etape: CampaignStatus;
  date: string;
  auteur: string;
  motif: string | null;
  force: boolean;
  /** Compte rendu de la réunion associée, s'il a été déposé. */
  compteRendu: string | null;
}

export interface CampaignMeeting {
  id: string;
  titre: string;
  date: string;
  /** « 09:30 » ; `null` : toute la journée. */
  debut: string | null;
  fin: string | null;
  lieu: string | null;
}

export interface SectionAssignment {
  code: SectionCode;
  responsable: SectionOwner | null;
  /** « Néant cette année ». */
  neant: boolean;
}

/** PUT /api/report/campaigns/{year}/settings */
export interface CampaignSettings {
  ouverture: string | null;
  finSaisie: string | null;
  finRevue: string | null;
  cloturePrevue: string | null;
  arreteBudget: string | null;
  rubriques: SectionAssignment[];
  relances: { actives: boolean; joursAvant: number[] };
}

/** GET /api/report/campaigns/{year} */
export interface ReportCampaignDetail extends ReportCampaign {
  parametres: CampaignSettings;
  historique: CampaignMilestone[];
  reunions: CampaignMeeting[];
  /** Le serveur sait envoyer les e-mails de relance automatique. */
  relancesDisponibles: boolean;
  /** Version finale générée : conservée (archivée) même après une réouverture. */
  versionFinale: { id: number; date: string } | null;
}

export interface TransitionCondition {
  key: string;
  label: string;
  ok: boolean;
  detail: string | null;
  /** Condition qui ne peut pas être contournée, même par un passage forcé. */
  imperative: boolean;
}

/** GET /api/report/campaigns/{year}/transition-checks — une entrée par passage possible. */
export interface TransitionCheck {
  from: CampaignStatus;
  to: CampaignStatus;
  /** `toutes` : toutes les conditions ; `une` : au moins une. */
  mode: 'toutes' | 'une';
  conditions: TransitionCondition[];
  pret: boolean;
  /** Passage forcé possible (super-admin, motif obligatoire). */
  forcable: boolean;
}

/** POST /api/report/campaigns/{year}/carry-over { apercu } */
export interface CarryOverPreview {
  source: number;
  elements: { label: string; nombre: number }[];
  /** Date d'une reprise déjà faite pour cette campagne. */
  dejaRepris: string | null;
}

export type AttentionKey = 'doctorants-etablissement' | 'publications-auteur' | 'cin' | 'rubriques-responsable' | 'soumis-7j';

/** GET /api/report/{year}/alerts — points calculés à partir des données, jamais une liste figée. */
export interface AttentionPoint {
  key: AttentionKey;
  label: string;
  detail: string;
  nombre: number;
}

/** GET /api/report/{year}/my-tasks */
export interface CampaignTask {
  id: string;
  titre: string;
  detail: string;
  etat: 'FAIT' | 'EN_COURS' | 'A_FAIRE';
  echeance: string | null;
  section: SectionCode | null;
}

// ── Écrans « Formulaires » et « Validation » ─────────────────────────

/** Pièce justificative d'une ligne (PDF de la publication, convention signée, attestation…). */
export interface RecordAttachment {
  nom: string;
  url: string;
}

/**
 * GET /api/report/{year}/sections/{code}/records — une ligne d'une rubrique, avec les cellules du tableau
 * du rapport (clés des colonnes de `report-sections.config.ts`) et son cycle de validation.
 */
export interface SectionRow {
  id: string;
  code: SectionCode;
  intitule: string;
  /** Valeurs affichées, par colonne ; `null` : non renseignée. Le CIN arrive en clair et est masqué à l'affichage. */
  cellules: Record<string, string | null>;
  /** Valeurs de saisie des rubriques propres au rapport (formulaire), `null` pour les données du site. */
  valeurs: Record<string, string | null> | null;
  etat: RecordState;
  auteur: string;
  creeLe: string;
  soumisLe: string | null;
  validePar: string | null;
  valideLe: string | null;
  motif: string | null;
  mienne: boolean;
  /** Fiche d'origine (rubriques liées aux données du site). */
  origine: { ecran: string; route: string; id: string | number } | null;
  pieceJointe: RecordAttachment | null;
  /** Année de référence de la ligne. */
  annee: number;
}

/** GET /api/report/{year}/records/{id}/history */
export interface RecordEvent {
  etat: RecordState | 'CREE' | 'MODIFIE';
  date: string;
  auteur: string;
  motif: string | null;
}

/** GET /api/report/{year}/records/{id} — ligne, historique et problèmes détectés par le serveur. */
export interface RecordDetail {
  row: SectionRow;
  historique: RecordEvent[];
  /** Ligne probablement en double (même intitulé dans la rubrique). */
  doublon: string | null;
}

/** GET/PUT /api/forms/F2 */
export interface ResumeForm {
  historique: string;
  thematiques: string;
  bilan: string;
  etat: RecordState;
  motif: string | null;
  misAJourPar: string | null;
  misAJourLe: string | null;
}

export interface BudgetLine {
  rubrique: string;
  /** Montants en dinars (TND). */
  alloue: number | null;
  engage: number | null;
}

/** GET/PUT /api/forms/F18 */
export interface BudgetForm {
  lignes: BudgetLine[];
  /** Date d'arrêté, lue dans la campagne (31/10 par défaut). */
  arrete: string | null;
  etat: RecordState;
  motif: string | null;
  misAJourPar: string | null;
  misAJourLe: string | null;
}

// ── Écran « Contrôles » (/admin/rapport/:annee/controles) ────────────

export type CheckLevel = 'BLOQUANT' | 'AVERTISSEMENT';
/** `ECHEC` : le contrôle signale des éléments ; `IGNORE` : avertissement écarté par un administrateur, avec motif. */
export type CheckOutcome = 'ECHEC' | 'REUSSI' | 'IGNORE';

/** Élément concerné par un contrôle : une ligne d'une rubrique (`ligne`) ou la rubrique elle-même. */
export interface CheckElement {
  libelle: string;
  detail: string | null;
  /** Identifiant de la ligne (SectionRow.id) ; `null` pour la rubrique entière ou un formulaire. */
  ligne: string | null;
}

/** Un contrôle appliqué à une rubrique (`id` = `{code}:{section}`). */
export interface CheckResult {
  id: string;
  code: string;
  niveau: CheckLevel;
  section: SectionCode;
  etat: CheckOutcome;
  /** Problème constaté, avec le nombre d'éléments ; vide si le contrôle est réussi. */
  message: string;
  elements: CheckElement[];
  ignore: { motif: string; par: string; le: string } | null;
}

/** GET /api/report/{year}/checks/details (POST /checks/run renvoie le même format). */
export interface ReportChecksDetail {
  annee: number;
  executeLe: string;
  resultats: CheckResult[];
}

// ── Écran « Récapitulatif » ──────────────────────────────────────────

/** Élément compté dans une ligne du récapitulatif, avec un lien vers sa ligne de rubrique. */
export interface SummaryElement {
  ligne: string;
  libelle: string;
}

export interface SummaryLineDetail {
  /** Code de la ligne (« I-1 »), voir SUMMARY_LINES. */
  code: string;
  valeur: number | null;
  precedent: number | null;
  elements: SummaryElement[];
}

/** Publications impactées (II-1) par axe : une publication compte pour chacun de ses axes. */
export interface AxisCount {
  axe: string;
  publications: number;
}

/** GET /api/report/{year}/summary?detail=true — valeurs, éléments comptés, N-1 et répartition par axe. */
export interface ReportSummaryDetail extends ReportSummary {
  lignes: SummaryLineDetail[];
  axes: AxisCount[] | null;
  /** Date du dernier calcul. */
  calculeLe: string;
}

// ── Écran « Aperçu » ─────────────────────────────────────────────────

/** GET /api/report/{year}/preview?format=json — données validées du document, telles que la génération les lit. */
export interface ReportPreviewData {
  annee: number;
  /** Dernière modification d'une donnée du rapport. */
  miseAJour: string | null;
  identite: Record<string, string | null>;
  resume: { historique: string; thematiques: string; bilan: string } | null;
  sections: { code: SectionCode; neant: boolean; lignes: SectionRow[] }[];
  budget: BudgetLine[];
  recapitulatif: SummaryLineDetail[];
}

// ── Écran « Rapports » ───────────────────────────────────────────────

export type FileFormat = 'DOCX' | 'PDF' | 'XLSX' | 'ZIP';

/** Un fichier produit par une génération (une version × un format). */
export interface ReportFile {
  id: number;
  versionId: number;
  format: FileFormat;
  nom: string;
  /** Octets. */
  taille: number;
  sha256: string;
  telechargements: number;
  /** Téléchargé au moins une fois par le compte connecté (onglet « Mes téléchargements »). */
  telechargeParMoi: boolean;
}

/** GET /api/report/{year}/versions?detail=true */
export interface ReportVersionDetail {
  id: number;
  numero: number;
  annee: number;
  nature: 'PROVISOIRE' | 'FINALE';
  avecCin: boolean;
  date: string;
  auteur: string;
  fichiers: ReportFile[];
  /** PDF signé par le directeur, déposé sur la version finale. */
  signe: ReportFile | null;
  archivee: boolean;
}

/** POST /api/report/{year}/generate */
export interface GenerateRequest {
  formats: FileFormat[];
  final: boolean;
  withCin: boolean;
}

export type FileTaskState = 'EN_ATTENTE' | 'EN_COURS' | 'PRET' | 'ECHEC' | 'ANNULE';

/** GET /api/report/tasks/{id} — progression par fichier. */
export interface GenerationTask {
  id: string;
  annee: number;
  etat: 'EN_COURS' | 'TERMINEE' | 'ANNULEE';
  versionId: number | null;
  fichiers: { format: FileFormat; nom: string; progression: number; etat: FileTaskState; taille: number | null; erreur: string | null; fichierId: number | null }[];
}

/** GET /api/report/files/{id}/download — lien signé, valable 10 minutes. */
export interface SignedLink {
  url: string | null;
  expireLe: string;
}

/** GET /api/report/files/{id}/downloads */
export interface DownloadEvent {
  par: string;
  le: string;
}
