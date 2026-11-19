export type StatutPublication = 'EN_ATTENTE' | 'PUBLIEE' | 'REJETEE';

export interface PublicationResponse {
  id: number;
  titre: string;
  resume: string;
  doi: string;
  cheminFichierPdf: string;
  nomFichierPdf: string;
   aunFichierPdf: boolean;
  anneePublication: number;
  statut: StatutPublication;
  motsCles: string[];
  dateCreation: string;
  dateDerniereModification: string;
  auteurNomComplet:string;
  compteId: number;
  compteNom: string;
  comptePrenom: string;

  // ── Champs facultatifs attendus de GET /api/search (pas encore fournis) ──
  type?: SearchPublicationType | null;
  venue?: string | null;
  editeur?: string | null;
  langue?: 'fr' | 'en' | null;
  axes?: { id: number; nom: string }[];
  classement?: { systeme: 'SJR' | 'CORE'; niveau: string } | null;
  nbPages?: number | null;
}

export type SearchPublicationType =
  | 'REVUE'
  | 'CONFERENCE_INTERNATIONALE'
  | 'CONFERENCE_NATIONALE'
  | 'CHAPITRE'
  | 'THESE';

export interface PublicationRequest {
  titre: string;
  resume: string;
  doi?: string;
  anneePublication: number;
  motsCles: string[];
}

export interface Domaine {
  id: number;
  nom: string;
}

export interface ChercheurProfile {
  id: number;
  nom: string;
  prenom: string;
  telephone: string;
  institution: string;
  domaines: Domaine[];
  dateCreation: string;
}

export interface DashboardStats {
  totalPublications: number;
  publiees: number;
  enAttente: number;
  rejetees: number;
  totalCitations: number;
  indexH: number;
  totalCollaborateurs: number;
  totalInstitutions: number;
  totalPays: number;
  totalTelechargements: number;
  telechargementsMoisCourant: number;
  tauxCitation: number;
  publicationsParDomaine: { domaine: string; count: number }[];
  activiteHebdo: { jour: string; count: number }[];
}