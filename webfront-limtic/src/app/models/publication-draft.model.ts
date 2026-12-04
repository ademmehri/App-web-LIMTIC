/**
 * Saisie d'une publication par l'assistant en 6 étapes.
 * Titre, résumé, DOI, année, mots-clés et PDF partent dans le multipart ; le type, le support, les auteurs
 * ordonnés, les axes et la visibilité partent dans la partie JSON `details`, enregistrée par le back et
 * renvoyée telle quelle dans `PublicationResponse.details`.
 */
export type PublicationKind = 'REVUE' | 'CONFERENCE_INTERNATIONALE' | 'CONFERENCE_NATIONALE' | 'CHAPITRE' | 'OUVRAGE' | 'RAPPORT_TECHNIQUE';

export type PublicationVisibility = 'PUBLIC' | 'RESUME' | 'INTERNE' | 'PRIVE';

export interface PublicationAuthor {
  /** Clé stable dans la liste (réordonnable). */
  key: string;
  interne: boolean;
  /** Slug du chercheur ou du doctorant pour un auteur interne. */
  ref: string | null;
  /** Fiche désignée par `ref` : chercheur (par défaut) ou doctorant. */
  kind?: 'chercheur' | 'doctorant' | null;
  /** Fiche reliée par le back (réponse seulement). */
  chercheurId?: number | null;
  doctorantId?: number | null;
  prenom: string;
  nom: string;
  etablissement: string | null;
  photoUrl: string | null;
}

export interface PublicationDetails {
  type: PublicationKind | null;
  // Revue
  journal: string;
  volume: string;
  numero: string;
  pages: string;
  issn: string;
  quartile: '' | 'Q1' | 'Q2' | 'Q3' | 'Q4';
  facteurImpact: string;
  indexation: string[];
  // Conférence
  conference: string;
  lieu: string;
  pays: string;
  dateDebut: string;
  dateFin: string;
  rangCore: '' | 'A*' | 'A' | 'B' | 'C';
  // Chapitre
  ouvrage: string;
  editeur: string;
  isbn: string;
  // Rapport technique
  institution: string;
  numeroRapport: string;
  // Commun
  auteurs: PublicationAuthor[];
  /** Identifiants des axes de recherche (entité « domaine » côté back). */
  axes: number[];
  visibilite: PublicationVisibility;
}

export interface PublicationDraft extends PublicationDetails {
  id: number | null;
  titre: string;
  annee: number | null;
  doi: string;
  resume: string;
  motsCles: string[];
  /** Nom du PDF déjà déposé (le fichier lui-même n'est pas conservé dans le brouillon). */
  fichierNom: string | null;
}

export const KIND_LABEL: Record<PublicationKind, string> = {
  REVUE: 'Article de revue',
  CONFERENCE_INTERNATIONALE: 'Conférence internationale',
  CONFERENCE_NATIONALE: 'Conférence nationale',
  CHAPITRE: 'Chapitre d’ouvrage',
  OUVRAGE: 'Ouvrage',
  RAPPORT_TECHNIQUE: 'Rapport technique',
};

export const VISIBILITY_LABEL: Record<PublicationVisibility, { label: string; hint: string }> = {
  PUBLIC: { label: 'Public', hint: 'Le PDF est téléchargeable par tous les visiteurs.' },
  RESUME: { label: 'Résumé seul', hint: 'La fiche et le résumé sont publics, le PDF reste réservé au laboratoire.' },
  INTERNE: { label: 'Interne', hint: 'La publication n’est visible que par les membres connectés.' },
  PRIVE: { label: 'Privé', hint: 'Visible uniquement par les auteurs et l’administration.' },
};

export const INDEXATIONS = ['Scopus', 'Web of Science', 'DBLP', 'IEEE Xplore', 'ACM DL', 'SpringerLink'] as const;

export function blankDraft(): PublicationDraft {
  return {
    id: null, titre: '', annee: new Date().getFullYear(), doi: '', resume: '', motsCles: [], fichierNom: null,
    type: null, journal: '', volume: '', numero: '', pages: '', issn: '', quartile: '', facteurImpact: '', indexation: [],
    conference: '', lieu: '', pays: '', dateDebut: '', dateFin: '', rangCore: '', ouvrage: '', editeur: '', isbn: '',
    institution: '', numeroRapport: '', auteurs: [], axes: [], visibilite: 'PUBLIC',
  };
}
