import { ResearchAxis, ResearcherPublication } from './researcher.model';

/**
 * Projets de recherche. Format cible de GET /api/projets et /api/projets/{slug}
 * (voir docs/backend-todo.md, B-4). Tant que ces endpoints n'existent pas, les projets
 * viennent de /api/moderateur/projects (`LegacyProject`) : les champs absents valent
 * `null` ou `[]` et ne sont pas affichés.
 */
export type ProjectType = 'INTERNATIONAL' | 'BILATERAL' | 'NATIONAL' | 'INDUSTRIEL';

/** Calculé à partir des dates ; `SUSPENDU` est choisi dans l'administration. */
export type ProjectStatus = 'A_VENIR' | 'EN_COURS' | 'TERMINE' | 'SUSPENDU';

export type ProjectVisibility = 'PUBLIC' | 'INTERNE';

/**
 * Validation par l'administration : un projet créé ou modifié par un chercheur est `SOUMIS`, rejeté il repasse en
 * `BROUILLON` (avec un motif), validé il est `VALIDE`. `null` : projet antérieur à la validation, publié.
 */
export type ProjectValidation = 'BROUILLON' | 'SOUMIS' | 'VALIDE' | 'VERROUILLE';

/** Membre du LIMTIC (chercheur ou doctorant). */
export interface ProjectMember {
  /** Identifiant de la fiche (chercheur ou doctorant), si connu. */
  id?: number | null;
  /** Slug de la page publique (/chercheurs/… ou /laboratoire/doctorants/…), `null` sans page. */
  slug: string | null;
  prenom: string;
  nom: string;
  photoUrl: string | null;
  /** Rôle dans le projet (« Responsable du lot 2 »). */
  role: string | null;
  type: 'CHERCHEUR' | 'DOCTORANT';
}

export interface ExternalParticipant {
  nom: string;
  etablissement: string | null;
  role: string | null;
}

export interface ProjectPartner {
  etablissement: string;
  /** Nom du pays en français (« Italie »). */
  pays: string;
  /** Code ISO 3166-1 alpha-2 (« IT »). */
  codePays: string | null;
  logoUrl: string | null;
  role: 'COORDINATEUR' | 'PARTENAIRE';
}

export type DeliverableStatus = 'A_FAIRE' | 'EN_COURS' | 'EN_REVUE' | 'TERMINE';

export interface Deliverable {
  id: number;
  titre: string;
  /** Date AAAA-MM-JJ. */
  echeance: string | null;
  statut: DeliverableStatus;
  /** Avancement saisi (%), `null` si non renseigné. */
  avancement: number | null;
  responsable: Pick<ProjectMember, 'prenom' | 'nom' | 'photoUrl'> | null;
  /** Visible dans l'onglet Calendrier de la page publique. */
  public: boolean;
  piecesJointes: number;
  commentaires: number;
}

/** Lot de travail (work package). */
export interface WorkPackage {
  id: number;
  /** « WP1 » */
  code: string | null;
  titre: string;
  debut: string | null;
  fin: string | null;
  /** Avancement saisi (%), `null` si non renseigné. */
  avancement: number | null;
  livrables: Deliverable[];
}

export interface ResearchProject {
  id: number;
  slug: string;
  titre: string;
  acronyme: string | null;
  /** Texte riche (HTML nettoyé côté serveur et à l'affichage). */
  description: string;
  dateDebut: string;
  dateFin: string | null;
  featured: boolean;
  imageUrl: string | null;
  projectUrl: string | null;
  type: ProjectType | null;
  /** Programme ou appel (« PRIMA », « PRF »). */
  programme: string | null;
  /** Organisme financeur (« Ministère de l'Enseignement supérieur »). */
  financeur?: string | null;
  /** Budget total en dinars (TND). */
  budget?: number | null;
  referenceConvention: string | null;
  coordinateur: ProjectMember | null;
  membres: ProjectMember[];
  participantsExternes: ExternalParticipant[];
  partenaires: ProjectPartner[];
  axes: ResearchAxis[];
  motsCles: string[];
  objectifs: string[];
  lots: WorkPackage[];
  /** Renseigné par GET /api/projets/{slug} uniquement. */
  publications: ResearcherPublication[];
  /** Publications liées, envoyées par l'administration (POST/PUT /api/admin/projets). */
  publicationIds: number[];
  visibilite: ProjectVisibility;
  suspendu: boolean;
  archive: boolean;
  /** Espace membres uniquement : statut de validation, motif du rejet. */
  validation?: ProjectValidation | null;
  motifRejet?: string | null;
  /** Espace membres uniquement : le compte connecté peut modifier ce projet (calculé par le serveur). */
  modifiable?: boolean | null;
}

export type ProjectSort = 'recents' | 'fin' | 'titre';
export type ProjectPeriod = 'tous' | 'en-cours' | 'a-venir' | 'termines';

/** GET /api/projets?statut=&type=&programme=&axe=&annee=&pays=&q=&tri=&page= */
export interface ProjectQuery {
  statut: ProjectPeriod;
  type: ProjectType | '';
  programme: string;
  axe: string;
  annee: string;
  pays: string;
  q: string;
  tri: ProjectSort;
  page: number;
}

export interface ProjectPage {
  items: ResearchProject[];
  total: number;
  page: number;
  /** Valeurs proposées par les filtres (tirées des données). */
  facettes: ProjectFacets;
}

export interface ProjectFacets {
  programmes: string[];
  pays: string[];
  annees: number[];
  axes: ResearchAxis[];
}

/** GET /api/projets/stats : `null` = donnée non disponible, la carte est masquée. */
export interface ProjectStats {
  enCours: number | null;
  internationaux: number | null;
  paysPartenaires: number | null;
  termines: number | null;
}

/** Format actuel du back : /api/moderateur/projects. */
export interface LegacyProject {
  id: number;
  title: string;
  description: string;
  startDate: string;
  endDate?: string | null;
  featured: boolean;
  imageUrl?: string | null;
  technologies?: string | null;
  projectUrl?: string | null;
  /** Modèle complet (BUG-21). */
  acronyme?: string | null;
  type?: string | null;
  funder?: string | null;
  programme?: string | null;
  referenceConvention?: string | null;
  budget?: number | string | null;
  /** Nom du coordinateur (repris de sa fiche) et identifiant de la fiche. */
  coordinator?: string | null;
  coordinateurId?: number | null;
  /** Noms des axes, séparés par des virgules. */
  researchAxis?: string | null;
  partenaires?: LegacyPartner[];
  membres?: LegacyMember[];
  statutValidation?: ProjectValidation | null;
  motifRejet?: string | null;
  modifiable?: boolean | null;
}

export interface LegacyPartner { etablissement: string; pays: string | null; role: string | null }
export interface LegacyMember { type: 'CHERCHEUR' | 'DOCTORANT'; refId: number; prenom?: string | null; nom?: string | null; role: string | null }

/** Corps de POST/PUT /api/moderateur/projects. */
export type LegacyProjectDto = Omit<LegacyProject, 'id' | 'statutValidation' | 'motifRejet' | 'modifiable'>;

/** PATCH /api/admin/projets/{id}/livrables/{livrableId} */
export type DeliverablePatch = Partial<Pick<Deliverable, 'statut' | 'avancement'>>;
