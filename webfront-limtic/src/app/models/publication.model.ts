import { PublicationDetails } from './publication-draft.model';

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

  // ── Modèle bibliographique (type, support, auteurs ordonnés, axes, visibilité) ──
  type?: SearchPublicationType | null;
  venue?: string | null;
  editeur?: string | null;
  indexations?: string[];
  quartile?: string | null;
  langue?: 'fr' | 'en' | null;
  axes?: { id: number; nom: string }[];
  classement?: { systeme: 'SJR' | 'CORE'; niveau: string } | null;
  nbPages?: number | null;
  visibilite?: 'PUBLIC' | 'RESUME' | 'INTERNE' | 'PRIVE';
  /** Le PDF est téléchargeable par tous les visiteurs. */
  pdfPublic?: boolean;
  /** Motif du dernier rejet, visible par l'auteur. */
  motifRejet?: string | null;
  details?: Partial<PublicationDetails> | null;
}

export type SearchPublicationType =
  | 'REVUE'
  | 'CONFERENCE_INTERNATIONALE'
  | 'CONFERENCE_NATIONALE'
  | 'CHAPITRE'
  | 'OUVRAGE'
  | 'RAPPORT_TECHNIQUE'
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
