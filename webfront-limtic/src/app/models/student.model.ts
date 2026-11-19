/**
 * Doctorants et mastériens du LIMTIC.
 * Les endpoints publics n'exposent jamais le CIN, le téléphone, l'adresse ni
 * l'e-mail personnel : ces champs n'existent que dans les modèles `…Admin`.
 */
import { AcademicLinks, GradeCode, ResearchAxis } from './researcher.model';

export type StudentType = 'doctorants' | 'masteriens';

/** Encadrant membre du LIMTIC : `slug` mène à sa page chercheur. */
export interface StudentSupervisor {
  nom: string;
  prenom: string;
  slug: string | null;
}

/** Renseigné seulement si l'étudiant l'a indiqué ; sinon les textes restent neutres. */
export type Genre = 'F' | 'M';

interface StudentBase {
  id: number;
  slug: string;
  nom: string;
  prenom: string;
  genre?: Genre | null;
  photoUrl: string | null;
  /** Sujet de thèse ou de mémoire. */
  sujet: string;
  coEncadrants: StudentSupervisor[];
  axe: ResearchAxis | null;
  etablissement: string;
  /** Date ISO (AAAA-MM-JJ) de la première inscription. */
  dateInscription: string;
  dateSoutenance: string | null;
  mention: string | null;
}

/** GET /api/doctorants — élément de la liste. */
export interface Doctorant extends StudentBase {
  directeurs: StudentSupervisor[];
  /** Année de thèse en cours (1, 2, 3…), fournie par le back. */
  anneeThese: number;
  statut: 'EN_COURS' | 'SOUTENU';
}

/** GET /api/masteriens — élément de la liste. */
export interface Masterien extends StudentBase {
  encadrant: StudentSupervisor;
  /** Année universitaire, au format « 2025-2026 ». */
  promotion: string;
  statut: 'EN_COURS' | 'DIPLOME';
}

export type Student = Doctorant | Masterien;

export function isDoctorant(s: Student): s is Doctorant {
  return 'directeurs' in s;
}

export type ValidationStatus = 'BROUILLON' | 'SOUMIS' | 'VALIDE';

/** Champs réservés à l'administration (GET /api/admin/doctorants…). */
export interface AdminFields {
  cin: string | null;
  email?: string | null;
  validation: ValidationStatus;
}

export type AdminStudent = Student & AdminFields;

export function isAdminStudent(s: Student): s is AdminStudent {
  return 'validation' in s;
}

/** POST / PUT /api/admin/{type} */
export interface StudentInput {
  nom: string;
  prenom: string;
  /** Adresse de contact (champ attendu côté back, voir docs/backend-todo.md). */
  email?: string | null;
  sujet: string;
  /** Slugs des chercheurs : directeurs (doctorant) ou encadrant (mastérien, un seul). */
  encadrants: string[];
  coEncadrants: string[];
  axe: string | null;
  etablissement: string;
  dateInscription: string;
  anneeThese: number | null;
  promotion: string | null;
  cin: string | null;
  validation: ValidationStatus;
}

/** PATCH /api/admin/{type}/{id}/soutenance */
export interface DefenseInput {
  dateSoutenance: string;
  mention: string;
}

/** POST /api/admin/{type}/import */
export interface ImportReport {
  importes: number;
  erreurs: { ligne: number; message: string }[];
}

// ── Fiche publique : GET /api/{type}/{slug} ─────────────────────────

export type SupervisorRole = 'DIRECTEUR' | 'CO_DIRECTEUR' | 'ENCADRANT' | 'CO_ENCADRANT';

export interface ProfileSupervisor extends StudentSupervisor {
  photoUrl: string | null;
  grade: GradeCode | null;
  role: SupervisorRole;
}

export type StepType = 'INSCRIPTION' | 'VALIDATION_SUJET' | 'PUBLICATION' | 'PRE_SOUTENANCE' | 'SOUTENANCE';
export type StepStatus = 'TERMINEE' | 'EN_COURS' | 'A_VENIR';

export interface StepFile {
  titre: string;
  /** Lien interne (« /publications/42 ») pour une publication, URL du fichier sinon. */
  url: string;
  type: 'PDF' | 'PUBLICATION';
}

export interface StudentStep {
  type: StepType;
  titre: string;
  /** Date ISO, absente si elle n'est pas encore fixée. */
  date?: string | null;
  description?: string | null;
  statut: StepStatus;
  fichiers?: StepFile[];
}

/** Profils académiques publics de l'étudiant (jamais d'e-mail personnel). */
export type StudentLinks = Pick<AcademicLinks, 'googleScholar' | 'orcid' | 'linkedin'>;

interface ProfileExtras {
  /** Résumé de la thèse ou du mémoire. */
  resume: string | null;
  motsCles: string[];
  /** Courte présentation rédigée par l'étudiant. */
  biographie: string | null;
  encadrants: ProfileSupervisor[];
  etapes: StudentStep[];
  /** Avancement déclaré, en %. */
  avancement?: number | null;
  dateSoutenancePrevue?: string | null;
  nbPublications: number | null;
  liens: StudentLinks;
}

export type DoctorantProfile = Doctorant & ProfileExtras;
export type MasterienProfile = Masterien & ProfileExtras;
export type StudentProfile = DoctorantProfile | MasterienProfile;

// ── Documents : GET /api/{type}/{slug}/documents ────────────────────

export type DocumentKind = 'MANUSCRIT' | 'MEMOIRE' | 'PRESENTATION' | 'RESUME_ETENDU' | 'AUTRE';

export interface StudentDocument {
  id: number;
  type: DocumentKind;
  titre: string;
  url: string;
  format: 'PDF' | 'PPTX' | 'DOCX' | 'ZIP';
  /** Taille en octets. */
  taille: number;
  /** Date de dépôt (ISO). */
  date: string;
  /** Les documents non publics ne doivent jamais être renvoyés par l'endpoint public. */
  public: boolean;
}
