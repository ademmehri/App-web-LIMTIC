import { ResearcherProfile } from './researcher.model';

/** Une fonction ou responsabilité du parcours du directeur. */
export interface CareerEntry {
  id: number;
  intitule: string;
  etablissement: string;
  /** AAAA-MM ou AAAA-MM-JJ */
  dateDebut: string;
  /** `null` = « aujourd'hui » */
  dateFin: string | null;
  description: string | null;
  /** 0 à 2 tuiles de chiffres (ex. { valeur: 18, libelle: 'Chercheurs' }) */
  chiffres: { valeur: string; libelle: string }[];
}

/** GET /api/laboratoire/directeur */
export interface LabDirector {
  /** Fiche chercheur publique du directeur (mêmes champs que /api/chercheurs/{slug}). */
  chercheur: ResearcherProfile;
  /** « Directeur du laboratoire » ou « Directrice du laboratoire ». */
  fonction: string;
  titreMot: string | null;
  /** HTML limité (p, strong, em, ul, ol, li, a, br), nettoyé à l'affichage. */
  motHtml: string | null;
  titreCitation: string | null;
  /** 300 caractères au plus ; section masquée si vide. */
  citation: string | null;
  /** Signature fournie par l'administration (PNG ou SVG à fond transparent de préférence ; JPG accepté). */
  signatureUrl: string | null;
  /** Portrait détouré (fond transparent), facultatif. */
  portraitUrl: string | null;
  /** Téléphone professionnel du laboratoire (jamais un numéro personnel). */
  telephone: string | null;
  parcours: CareerEntry[];
}

/** PUT /api/admin/laboratoire/directeur (partie JSON du formulaire multipart) */
export interface LabDirectorUpdate {
  chercheurSlug: string;
  fonction: string;
  titreMot: string | null;
  motHtml: string | null;
  titreCitation: string | null;
  citation: string | null;
  telephone: string | null;
  supprimerSignature: boolean;
  supprimerPortrait: boolean;
  parcours: Omit<CareerEntry, 'id'>[];
}
