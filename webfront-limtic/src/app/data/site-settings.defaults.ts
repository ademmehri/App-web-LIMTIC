import { NetworkKey, SiteNetwork, SiteSettings } from '../models/site-settings.model';

/** Réseaux proposés, dans l'ordre d'affichage, avec le préfixe d'URL attendu. */
export const NETWORKS: { key: NetworkKey; label: string; prefix: string; mono: string; placeholder: string }[] = [
  { key: 'linkedin', label: 'LinkedIn', prefix: 'https://www.linkedin.com/company/', mono: 'in', placeholder: 'limtic' },
  { key: 'facebook', label: 'Facebook', prefix: 'https://www.facebook.com/', mono: 'f', placeholder: 'limtic' },
  { key: 'x', label: 'X', prefix: 'https://x.com/', mono: 'X', placeholder: 'limtic' },
  { key: 'youtube', label: 'YouTube', prefix: 'https://www.youtube.com/@', mono: 'YT', placeholder: 'limtic' },
  { key: 'researchgate', label: 'ResearchGate', prefix: 'https://www.researchgate.net/lab/', mono: 'RG', placeholder: 'LIMTIC-Laboratoire' },
  { key: 'scholar', label: 'Google Scholar', prefix: 'https://scholar.google.com/citations?user=', mono: 'GS', placeholder: 'identifiant du profil' },
  { key: 'github', label: 'GitHub', prefix: 'https://github.com/', mono: 'GH', placeholder: 'limtic' },
];

const emptyNetworks = () =>
  Object.fromEntries(NETWORKS.map(n => [n.key, { url: null, visible: true }])) as Record<NetworkKey, SiteNetwork>;

export const DEFAULT_LOGO = 'assets/logo-limtic.jpg';
export const DEFAULT_FAVICON = 'favicon.ico';

/**
 * Valeurs utilisées tant que les paramètres ne sont pas renseignés (ou que l'API ne répond pas) :
 * nom et logo actuels, aucune coordonnée inventée.
 */
export const DEFAULT_SETTINGS: SiteSettings = {
  identite: {
    nom: 'Laboratoire de recherche en Informatique, Modélisation et Traitement de l’Information et de la Connaissance',
    acronyme: 'LIMTIC',
    etablissement: 'Institut Supérieur d’Informatique (ISI)',
    universite: 'Université de Tunis El Manar',
    presentation: '',
    code: null,
  },
  logos: { clair: null, sombre: null, favicon: null },
  contact: {
    email: null, telephone: null, fax: null, adresse: null, codePostal: null, ville: null, pays: null, horaires: null, coordonnees: null,
  },
  reseaux: emptyNetworks(),
  seo: {
    titre: 'LIMTIC — Laboratoire de recherche en Informatique',
    description: 'LIMTIC : Laboratoire de recherche en Informatique, Modélisation et Traitement de l’Information et de la Connaissance — ISI, Université de Tunis El Manar.',
    motsCles: [],
    image: null,
  },
  conservationMessagesMois: 12,
};
