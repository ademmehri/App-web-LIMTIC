/**
 * Universités et institutions partenaires du LIMTIC.
 *
 * Données de départ À CONFIRMER PAR L'ÉQUIPE. Cette liste est volontairement
 * isolée pour pouvoir être remplacée plus tard par un appel à l'API (gestion admin).
 *
 * - `logo` : chemin dans src/assets/partners/ (SVG ou PNG fourni par l'équipe).
 *   `null` (ou fichier introuvable) => une pastille texte avec le nom est affichée.
 * - `url`  : site officiel ; chaîne vide => l'élément n'est pas cliquable.
 * - Ne jamais télécharger de logo depuis Internet : uniquement des fichiers fournis.
 */
export interface Partner {
  /** Nom complet (sert aussi d'attribut alt) */
  name: string;
  /** Libellé court pour la pastille texte */
  shortName?: string;
  logo: string | null;
  url: string;
  country: string;
  /** Contexte de collaboration (projet…) */
  context?: string;
}

export const PARTNERS: Partner[] = [
  {
    name: 'Université de Tunis El Manar',
    shortName: 'Univ. Tunis El Manar',
    logo: 'assets/partners/utm.jpg',
    url: 'https://www.utm.rnu.tn',
    country: 'Tunisie',
  },
  {
    name: 'Institut Supérieur d\'Informatique (ISI)',
    shortName: 'ISI',
    logo: 'assets/partners/isi.png',
    url: 'https://isi.rnu.tn',
    country: 'Tunisie',
  },
  {
    name: 'Jeju National University',
    logo: 'assets/partners/jeju.svg',
    url: 'https://www.jejunu.ac.kr',
    country: 'Corée du Sud',
  },
  {
    name: 'Incheon National University',
    logo: 'assets/partners/incheon.jpg',
    url: 'https://www.inu.ac.kr',
    country: 'Corée du Sud',
    context: 'Projet SI(PF)2-AI',
  },
  {
    name: 'Union européenne',
    logo: 'assets/partners/unione.webp',
    url: 'https://european-union.europa.eu',
    country: 'Europe',
  },
];

/** Établissements de tutelle (pied de page, page « Le laboratoire ») : l'ISI et l'Université de Tunis El Manar. */
export const TUTELLES: Partner[] = PARTNERS.filter(p => /^Institut Supérieur d'Informatique|^Université de Tunis El Manar/.test(p.name));
