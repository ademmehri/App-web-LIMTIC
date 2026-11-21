/** Liens de navigation centralisés (menu, pied de page, fil d'Ariane). */
export interface SiteSubLink {
  key: 'presentation' | 'directeur' | 'doctorants';
  path: string;
  fragment?: string;
}

export interface SiteLink {
  key: 'laboratoire' | 'axes' | 'chercheurs' | 'publications' | 'projets' | 'evenements' | 'actualites';
  path: string;
  fragment?: string;
  /** Sur l'accueil, le lien fait défiler vers cette section au lieu d'ouvrir `path`. */
  homeFragment?: string;
  /** Sous-menu déroulant (desktop) / liste indentée (mobile). */
  children?: SiteSubLink[];
}

export const MAIN_LINKS: SiteLink[] = [
  { key: 'laboratoire',  path: '/laboratoire', children: [
    { key: 'presentation', path: '/laboratoire' },
    { key: 'directeur',    path: '/laboratoire/directeur' },
    { key: 'doctorants',   path: '/laboratoire/doctorants' },
  ] },
  { key: 'axes',         path: '/axes', homeFragment: 'axes' },
  { key: 'chercheurs',   path: '/chercheurs' },
  { key: 'publications', path: '/publications' },
  { key: 'projets',      path: '/projets' },
  { key: 'evenements',   path: '/evenements' },
  { key: 'actualites',   path: '/actualites' },
];

export const CONTACT_LINK: { path: string; fragment?: string } = { path: '/contact' };
/** Politique de confidentialité (formulaire de contact, pied de page). */
export const PRIVACY_LINK = '/confidentialite';
export const RESEARCHERS_LINK = MAIN_LINKS.find(l => l.key === 'chercheurs')!;
