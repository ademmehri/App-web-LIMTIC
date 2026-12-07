import { GeoPoint } from './event.model';

/**
 * Paramètres du site : GET /api/parametres (public), PUT /api/admin/parametres/{groupe}.
 * Les coordonnées et les réseaux passent encore par PUT /api/admin/parametres/contact.
 */
export type NetworkKey = 'linkedin' | 'facebook' | 'x' | 'youtube' | 'researchgate' | 'scholar' | 'github';

export interface SiteIdentity {
  nom: string;
  acronyme: string;
  etablissement: string;
  universite: string;
  presentation: string;
  /** Code de la structure (ex. « LR99ES01 »), page de garde du rapport d'activité (F1). */
  code: string | null;
}

export interface SiteLogos {
  /** Logo sur fond clair (navbar, documents). */
  clair: string | null;
  /** Logo sur fond sombre (pied de page). */
  sombre: string | null;
  favicon: string | null;
}

export interface SiteContact {
  email: string | null;
  telephone: string | null;
  fax: string | null;
  adresse: string | null;
  codePostal: string | null;
  ville: string | null;
  pays: string | null;
  horaires: string | null;
  coordonnees: GeoPoint | null;
}

export interface SiteNetwork {
  /** URL complète (https://…), `null` si non renseignée. */
  url: string | null;
  visible: boolean;
}

export interface SiteSeo {
  titre: string;
  description: string;
  motsCles: string[];
  /** Image de partage 1200 × 630. */
  image: string | null;
}

export interface SiteSettings {
  identite: SiteIdentity;
  logos: SiteLogos;
  contact: SiteContact;
  reseaux: Record<NetworkKey, SiteNetwork>;
  seo: SiteSeo;
  /** Durée de conservation des messages de contact, en mois. */
  conservationMessagesMois: number;
}

export type SettingsGroup = 'identite' | 'contact' | 'reseaux' | 'seo';

/** Fichiers envoyés par POST /api/admin/parametres/fichiers/{type} (multipart `fichier`) → `{ "url": "…" }`. */
export type SettingsFile = 'logo-clair' | 'logo-sombre' | 'favicon' | 'partage';
