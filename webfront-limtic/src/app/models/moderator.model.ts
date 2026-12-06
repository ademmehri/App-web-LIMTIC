import { Compte } from "./compte.model";
import { Domaine } from "./publication.model";

// ── ENUMS ────────────────────────────────────────────────────────────────────
export type NewsType = 'ACTUALITY' | 'ANNOUNCEMENT';

// ── MODELS (responses from backend) ──────────────────────────────────────────
export interface HomeContent {
  id: number;
  sectionKey: string;
  sectionTitle: string;
  content: string;
  displayOrder: number;
  active: boolean;
}

export interface News {
  id: number;
  title: string;
  content: string;
  type: NewsType;
  published: boolean;
  /** Circuit de validation (BUG-11) ; absent des réponses antérieures. */
  statut?: 'BROUILLON' | 'EN_ATTENTE' | 'PUBLIEE' | 'REJETEE';
  motifRejet?: string | null;
  dateValidation?: string | null;
  author?: { id: number; nom: string; prenom: string } | null;
  authorNom?: string;
  authorPrenom?: string;
  createdAt?: string;
  /** Image de couverture (servie par /api/fichiers/…). */
  imageUrl?: string | null;
  imageAlt?: string | null;
  imageLegende?: string | null;
  imageCredit?: string | null;
}

// ── DTOs (request bodies) ─────────────────────────────────────────────────────
export interface HomeContentDto {
  sectionKey: string;
  sectionTitle: string;
  content: string;
  displayOrder: number;
  active: boolean;
}

export interface NewsDto {
  title: string;
  content: string;
  type: NewsType;
  published: boolean;
  /** Image déjà en place (null : retirée) ; un nouveau fichier est envoyé ensuite par POST …/{id}/image. */
  imageUrl?: string | null;
  imageAlt?: string | null;
  imageLegende?: string | null;
  imageCredit?: string | null;
}

export interface Chercheur {
  id: number;
  telephone: string;
  institution: string;
  compte: Compte;
  domaines: Domaine[];
  photoUrl?: string | null;
  /** Colonnes du rapport F3, exigées pour soumettre ou valider la fiche. */
  grade?: string | null;
  dateEntree?: string | null;
  etablissement?: { id: number; nom: string } | null;
  /** Le CIN n'est jamais renvoyé : seulement s'il est déjà enregistré. */
  cinRenseigne?: boolean;
  /** Circuit de validation de la fiche : seules les fiches validées (ou verrouillées) sont publiques. */
  statutValidation?: 'BROUILLON' | 'SOUMIS' | 'VALIDE' | 'VERROUILLE';
  motifRejet?: string | null;
  dateCreation: string;
  dateDerniereModification: string;
}