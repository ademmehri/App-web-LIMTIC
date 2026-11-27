/**
 * Axes de recherche du LIMTIC. Dans l'API actuelle, un axe est un « Domaine »
 * (GET /api/domaines) : ces modèles l'étendent sans le remplacer.
 */
import { Domaine } from './domain.model';
import { GradeCode, ResearcherPublication } from './researcher.model';

export interface AxisCounts {
  chercheurs: number;
  doctorants: number;
  masteriens: number;
  publications: number | null;
  projets: number | null;
}

export interface AxisLead {
  slug: string;
  prenom: string;
  nom: string;
  grade: GradeCode;
  photoUrl: string | null;
}

/** Image choisie dans l'administration (URL complète ou chemin d'asset). */
export interface AxisPhoto {
  url: string;
  /** Texte alternatif décrivant l'image. */
  alt: string;
}

/** GET /api/axes — élément de la liste. */
export interface AxisSummary extends Domaine {
  slug: string;
  acronyme: string | null;
  /** Description courte (une ou deux phrases). */
  description: string;
  imagePrincipale: AxisPhoto | null;
  imageSecondaire: AxisPhoto | null;
  responsables: AxisLead[];
  compteurs: AxisCounts;
}

/** GET /api/axes */
export interface AxesOverview {
  axes: AxisSummary[];
  /** Effectifs du laboratoire, sans double compte des membres de plusieurs axes. */
  totaux: { chercheurs: number; doctorants: number; publications: number | null };
}

export interface AxisTheme {
  id: number;
  slug: string;
  intitule: string;
  description: string;
  motsCles: string[];
  ordre: number;
  nbPublications: number;
}

export interface AxisGalleryItem {
  id: number;
  url: string;
  alt: string;
  titre: string;
  annee: number | null;
  legende: string | null;
  ordre: number;
}

/** Phrase forte : `motsEnValeur` sont des extraits exacts de `texte`. */
export interface AxisStatement {
  texte: string;
  motsEnValeur: string[];
}

/** GET /api/axes/{slug} */
export interface AxisDetail extends AxisSummary {
  /** Présentation détaillée, HTML nettoyé côté serveur (liste blanche). */
  presentation: string | null;
  phraseForte: AxisStatement | null;
  sousThemes: AxisTheme[];
  galerie: AxisGalleryItem[];
  /** Premiers membres pour les avatars de l'en-tête. */
  apercuMembres: { prenom: string; nom: string; photoUrl: string | null }[];
}

/** GET /api/publications?axe={slug} */
export interface AxisPublication extends ResearcherPublication {
  /** Résumé (extrait affiché sur la carte à la une). */
  resume: string | null;
  /** Slug du sous-thème rattaché. */
  sousTheme: string | null;
  imageUrl: string | null;
}

/** GET /api/projets?axe={slug} */
export interface AxisProject {
  id: number;
  /** Slug de la page /projets/{slug} (à défaut, l'identifiant). */
  slug?: string | null;
  titre: string;
  acronyme: string | null;
  imageUrl: string | null;
  dateDebut: string;
  dateFin: string | null;
  statut: 'EN_COURS' | 'TERMINE';
}

/** GET /api/evenements?axe={slug} */
export interface AxisNews {
  id: number;
  titre: string;
  date: string;
  extrait: string;
  imageUrl: string | null;
  /** Lien vers l'article complet (interne ou externe). */
  url: string | null;
}

/** PUT /api/admin/axes/{id} — champ `donnees` du multipart (les fichiers sont envoyés à part). */
export interface AxisUpdate {
  nom: string;
  acronyme: string | null;
  slug: string;
  description: string;
  presentation: string;
  phraseForte: AxisStatement | null;
  responsables: string[];
  membres: string[];
  sousThemes: Omit<AxisTheme, 'id' | 'nbPublications'>[];
  galerie: { id: number | null; titre: string; annee: number | null; legende: string | null; alt: string; ordre: number }[];
  supprimerImagePrincipale: boolean;
  supprimerImageSecondaire: boolean;
}
