/**
 * Actualités du laboratoire (nouvelles courtes : publication acceptée, prix, soutenance…).
 * Format cible de GET /api/actualites et /api/admin/actualites (docs/backend-todo.md, B-5).
 * Tant que ces endpoints n'existent pas, `NewsService` convertit l'ancien modèle `News`
 * (/api/moderateur/news) : les champs absents valent `null` et sont masqués.
 */
import { GradeCode } from './researcher.model';

export type NewsStatus = 'BROUILLON' | 'EN_ATTENTE' | 'PUBLIEE' | 'PROGRAMMEE' | 'REJETEE';

export type NewsLinkType = 'PUBLICATION' | 'PROJET' | 'EVENEMENT' | 'CHERCHEUR';

/** Catégorie administrable (« Distinctions », « Soutenances »…). */
export interface NewsCategory {
  slug: string;
  nom: string;
}

export interface NewsAxis {
  slug: string;
  nom: string;
}

export interface NewsAuthor {
  /** Fiche chercheur (/chercheurs/{slug}) ; `null` pour un compte sans fiche. */
  slug: string | null;
  prenom: string;
  nom: string;
  grade: GradeCode | null;
  photoUrl: string | null;
}

export interface NewsImage {
  url: string;
  alt: string;
  legende: string | null;
  credit: string | null;
}

/** Élément du site auquel l'actualité renvoie. `ref` : slug (projet, événement, chercheur) ou identifiant (publication). */
export interface NewsLink {
  type: NewsLinkType;
  ref: string;
  titre: string;
}

export interface NewsSummary {
  id: number;
  slug: string;
  titre: string;
  chapeau: string;
  categorie: NewsCategory | null;
  axe: NewsAxis | null;
  image: NewsImage | null;
  auteur: NewsAuthor | null;
  aLaUne: boolean;
  statut: NewsStatus;
  /** Date de publication (effective ou programmée), ISO 8601. */
  datePublication: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface NewsItem extends NewsSummary {
  /** HTML nettoyé par liste blanche (h2, h3, p, listes, citation, image, lien). */
  contenu: string;
  elementLie: NewsLink | null;
  motifRejet: string | null;
}

/** Filtres de GET /api/actualites (portés par l'URL de /actualites). */
export interface NewsQuery {
  categorie: string;
  axe: string;
  annee: string;
  q: string;
  page: number;
}

export interface NewsFacets {
  categories: NewsCategory[];
  axes: NewsAxis[];
  annees: number[];
}

export interface NewsPage {
  items: NewsSummary[];
  total: number;
  page: number;
  taille: number;
  facettes: NewsFacets;
}

/** Corps de POST / PUT /api/admin/actualites (partie JSON « donnees » du multipart). */
export interface NewsDraft {
  id: number | null;
  titre: string;
  slug: string;
  chapeau: string;
  contenu: string;
  categorie: string;
  axe: string;
  elementLie: NewsLink | null;
  image: NewsImage | null;
  auteur: string | null;
  aLaUne: boolean;
  statut: NewsStatus;
  datePublication: string | null;
}

/** Option du choix d'un élément lié. */
export interface NewsLinkOption {
  ref: string;
  titre: string;
  detail: string;
}
