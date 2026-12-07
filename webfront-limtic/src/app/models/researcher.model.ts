/**
 * Modèles publics des chercheurs du LIMTIC.
 * Aucune donnée personnelle sensible (CIN, téléphone, adresse) n'y figure :
 * le back ne doit jamais les exposer sur ces endpoints publics.
 */

/** Grades de l'enseignement supérieur tunisien. */
export type GradeCode = 'PR' | 'MC' | 'MT' | 'MA' | 'TE' | 'AS';

/** Statut dans le laboratoire. */
export type ResearcherStatus = 'ACTIF' | 'EMERITE' | 'RETRAITE';

export interface ResearchAxis {
  slug: string;
  nom: string;
}

/** Profils académiques : seuls les liens renseignés sont affichés. */
export interface AcademicLinks {
  googleScholar?: string | null;
  orcid?: string | null;
  researchGate?: string | null;
  linkedin?: string | null;
  email?: string | null;
}

/** GET /api/chercheurs — élément de la liste. */
export interface ResearcherSummary {
  slug: string;
  prenom: string;
  nom: string;
  grade: GradeCode;
  statut: ResearcherStatus;
  etablissement: string;
  /** Spécialité (texte libre de la fiche), facultative. */
  specialite?: string | null;
  photoUrl: string | null;
  /** Le premier axe est l'axe principal. */
  axes: ResearchAxis[];
  liens: AcademicLinks;
  nbPublications: number | null;
}

/** GET /api/chercheurs/{slug} */
export interface ResearcherProfile extends ResearcherSummary {
  biographie: string | null;
  bureau: string | null;
  stats: {
    publications: number | null;
    doctorantsEncadres: number | null;
    projets: number | null;
  };
}

export type PublicationType =
  | 'REVUE'
  | 'CONFERENCE_INTERNATIONALE'
  | 'CONFERENCE_NATIONALE'
  | 'CHAPITRE'
  | 'OUVRAGE'
  | 'RAPPORT';

/** Classement : SJR (quartiles de revues) ou CORE (conférences). */
export type PublicationRanking =
  | { systeme: 'SJR'; niveau: 'Q1' | 'Q2' | 'Q3' | 'Q4' }
  | { systeme: 'CORE'; niveau: 'A*' | 'A' | 'B' | 'C' };

export interface PublicationAuthor {
  prenom: string;
  nom: string;
  /** Renseigné uniquement pour les membres du LIMTIC (lien vers leur profil). */
  slug: string | null;
  photoUrl: string | null;
}

/** GET /api/chercheurs/{slug}/publications */
export interface ResearcherPublication {
  id: number;
  titre: string;
  type: PublicationType;
  /** Revue, conférence ou éditeur. */
  venue: string | null;
  /** Date ISO (AAAA-MM-JJ) ou année seule (AAAA). */
  date: string;
  classement: PublicationRanking | null;
  auteurs: PublicationAuthor[];
  doi: string | null;
  /** URL du PDF, renseignée seulement s'il est public. */
  pdfUrl: string | null;
  motsCles: string[];
  /** Axe(s) de rattachement, si l'API les fournit (tri et export par axe). */
  axes?: ResearchAxis[];
}

/** Personne liée à un encadrement (étudiant ou co-encadrant). */
export interface SupervisionPerson {
  id?: number;
  prenom: string;
  nom: string;
  photoUrl: string | null;
  /** Renseigné si la personne a une page dans l'annuaire du LIMTIC. */
  slug?: string | null;
}

/** GET /api/chercheurs/{slug}/encadrements */
export interface Supervision {
  id: number;
  etudiant: SupervisionPerson & { id: number };
  type: 'THESE' | 'MASTERE';
  sujet: string;
  role: 'DIRECTEUR' | 'CO_ENCADRANT';
  coEncadrants: SupervisionPerson[];
  /** Date ISO (AAAA-MM-JJ) de la première inscription, si connue. */
  dateInscription: string | null;
  anneePremiereInscription: number;
  statut: 'EN_COURS' | 'SOUTENU' | 'ABANDONNE';
  dateSoutenance?: string | null;
  /** Année de soutenance prévue, si elle a été fixée. */
  anneeSoutenancePrevue?: number | null;
  mention?: string | null;
  /** Avancement déclaré, en %. */
  avancement?: number | null;
  nbPublications?: number | null;
  /** Slug de la fiche publique de l'étudiant (/laboratoire/doctorants/… ou /masteriens/…). */
  ficheSlug?: string | null;
}

/** GET /api/chercheurs/{slug}/projets */
export interface ResearcherProject {
  id: number;
  /** Slug de la page /projets/{slug} (à défaut, l'identifiant). */
  slug?: string | null;
  titre: string;
  acronyme: string | null;
  financement: string | null;
  anneeDebut: number;
  anneeFin: number | null;
  role: 'COORDINATEUR' | 'RESPONSABLE' | 'MEMBRE';
}

/** GET /api/chercheurs/{slug}/co-auteurs */
export interface CoAuthor {
  slug: string;
  prenom: string;
  nom: string;
  grade: GradeCode;
  photoUrl: string | null;
  publicationsCommunes: number;
}
