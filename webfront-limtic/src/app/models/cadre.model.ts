import { ResearchAxis } from './researcher.model';

/** Cadre équivalent assistant (ingénieur, technicien supérieur…) rattaché au laboratoire. */
export type CadreStatut = 'ACTIF' | 'ARCHIVE';

/** GET /api/admin/cadres */
export interface Cadre {
  id: number;
  nom: string;
  prenom: string;
  email: string | null;
  /** Masqué (« •••• 1234 ») ; le CIN en clair se consulte à la demande (journalisé). */
  cin: string | null;
  photoUrl: string | null;
  grade: string;
  etablissement: string;
  axe: ResearchAxis | null;
  /** AAAA-MM-JJ */
  dateRecrutement: string;
  statut: CadreStatut;
}

/** POST /api/admin/cadres · PUT /api/admin/cadres/{id} (`axe` : slug de l'axe). */
export interface CadreInput {
  nom: string;
  prenom: string;
  email: string | null;
  cin: string | null;
  grade: string;
  etablissement: string;
  axe: string | null;
  dateRecrutement: string;
  statut: CadreStatut;
}

export const CADRE_GRADES = [
  'Ingénieur principal',
  'Ingénieur en chef',
  'Ingénieur des travaux',
  'Technicien supérieur',
  'Analyste',
] as const;
