/** Documents PDF du moteur de recherche documentaire (partie Brahim, `/api/documents`). */

export type DocumentStatut = 'TELEVERSE' | 'EN_TRAITEMENT' | 'A_VERIFIER' | 'PUBLIE' | 'ECHEC' | 'RETIRE';

export type DocumentVisibilite = 'PUBLIC' | 'PUBLIC_RESUME_SEUL' | 'INTERNE' | 'PRIVE';

export interface DocumentFichier {
  id: number;
  nomOriginal: string;
  typeMimeReel: string;
  taille: number;
  dateTeleversement: string;
}

export interface DocumentHistorique {
  id: number;
  /** TELEVERSE, EN_TRAITEMENT, A_VERIFIER, PUBLIE, ECHEC, RETIRE, VISIBILITE_MODIFIEE, PUBLICATION_RATTACHEE… */
  etape: string;
  details: string | null;
  dateEtape: string;
}

/** `DocumentResponseDto` : dates au format ISO local (`LocalDateTime`). */
export interface DocumentDto {
  id: number;
  titre: string;
  /** Auteurs séparés par « ; » (rapprochement fait par l'extraction). */
  auteurs: string | null;
  annee: number | null;
  doi: string | null;
  resumeFr: string | null;
  resumeEn: string | null;
  /** Texte libre extrait de la section « Mots-clés » (séparateurs variables). */
  motsCles: string | null;
  /** FR, EN ou INCONNUE. */
  langue: string | null;
  publicationId: number | null;
  statut: DocumentStatut;
  visibilite: DocumentVisibilite;
  dateCreation: string;
  dateModification: string | null;
  dateFinEmbargo: string | null;
  fichiers: DocumentFichier[];
  historique: DocumentHistorique[];
}

export interface DocumentPage {
  id: number;
  numeroPage: number;
  contenu: string;
}

/** Ligne de `GET /api/search/{id}/similar` (distance cosinus : 0 = identique). */
export interface SimilarDocument {
  id: number;
  titre: string;
  annee: number | null;
  distance: number;
}

/** Métadonnées corrigées dans l'écran de vérification. */
export interface DocumentMetadata {
  titre: string;
  auteurs: string[];
  annee: number | null;
  doi: string;
  langue: string;
  resumeFr: string;
  resumeEn: string;
  motsCles: string[];
}

export interface VisibilityChoice {
  visibilite: DocumentVisibilite;
  /** ISO local (`2027-01-31T00:00:00`) ou `null`. */
  dateFinEmbargo: string | null;
}
