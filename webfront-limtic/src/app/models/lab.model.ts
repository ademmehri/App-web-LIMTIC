/**
 * Présentation du laboratoire : GET /api/laboratoire/presentation (public),
 * PUT /api/admin/laboratoire/presentation (voir docs/backend-todo.md, Y-15).
 * Tous les textes viennent de l'administration ; un champ vide masque sa section.
 */
export interface LabPhoto {
  url: string;
  alt: string;
}

export type LabSectionKey = 'mission' | 'vision' | 'histoire';

export interface LabSection {
  titre: string;
  texte: string;
  /** Jusqu'à 4 points clés. */
  points: string[];
  /** 0, 1 ou 2 photos (grande puis petite). */
  photos: LabPhoto[];
}

export interface LabMilestone {
  annee: number;
  libelle: string;
}

export interface LabVideo {
  type: 'FICHIER' | 'YOUTUBE';
  /** URL du fichier (MP4) ou de la vidéo YouTube. */
  url: string;
  couverture: string | null;
}

export type LabWorkIcon = 'layers' | 'cap' | 'users' | 'award' | 'globe' | 'book' | 'flask' | 'chart';

export interface LabWorkItem {
  icone: LabWorkIcon;
  titre: string;
  texte: string;
}

export interface LabTestimonial {
  id: number;
  nom: string;
  fonction: string;
  photoUrl: string | null;
  citation: string;
  /** Accord de la personne pour la publication : sans accord, le témoignage n'est jamais renvoyé par l'API publique. */
  accord: boolean;
}

export interface LabPresentation {
  introduction: string;
  sections: Record<LabSectionKey, LabSection>;
  dates: LabMilestone[];
  sousTitreFonctionnement: string;
  video: LabVideo | null;
  /** Photo de la carte média quand aucune vidéo n'est renseignée. */
  photoFonctionnement: LabPhoto | null;
  fonctionnement: LabWorkItem[];
  temoignages: LabTestimonial[];
}

export const EMPTY_SECTION: LabSection = { titre: '', texte: '', points: [], photos: [] };

export const EMPTY_PRESENTATION: LabPresentation = {
  introduction: '',
  sections: { mission: EMPTY_SECTION, vision: EMPTY_SECTION, histoire: EMPTY_SECTION },
  dates: [],
  sousTitreFonctionnement: '',
  video: null,
  photoFonctionnement: null,
  fonctionnement: [],
  temoignages: [],
};
