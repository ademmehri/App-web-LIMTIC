/**
 * Liens de navigation centralisés.
 * La page « Le laboratoire »
 * n'existent pas encore : elles pointent provisoirement vers des sections de
 * l'accueil (ancres). Il suffira de changer `path` / `fragment` ici quand
 * les pages seront créées.
 */
export interface SiteSubLink {
  key: 'presentation' | 'directeur' | 'doctorants';
  path: string;
  fragment?: string;
}

export interface SiteLink {
  key: 'laboratoire' | 'axes' | 'chercheurs' | 'publications' | 'projets' | 'evenements';
  path: string;
  fragment?: string;
  /** Sur l'accueil, le lien fait défiler vers cette section au lieu d'ouvrir `path`. */
  homeFragment?: string;
  /** Sous-menu déroulant (desktop) / liste indentée (mobile). */
  children?: SiteSubLink[];
}

export const MAIN_LINKS: SiteLink[] = [
  { key: 'laboratoire',  path: '/home', fragment: 'axes', children: [
    { key: 'presentation', path: '/home', fragment: 'axes' },
    { key: 'directeur',    path: '/laboratoire/directeur' },
    { key: 'doctorants',   path: '/laboratoire/doctorants' },
  ] },
  { key: 'axes',         path: '/axes', homeFragment: 'axes' },
  { key: 'chercheurs',   path: '/chercheurs' },
  { key: 'publications', path: '/publications' },
  { key: 'projets',      path: '/projects' },
  { key: 'evenements',   path: '/evenements' },
];

export const CONTACT_LINK: { path: string; fragment?: string } = { path: '/contact' };
/** TODO équipe : page « Politique de confidentialité » à créer. */
export const PRIVACY_LINK = '/confidentialite';
export const RESEARCHERS_LINK = MAIN_LINKS.find(l => l.key === 'chercheurs')!;
export const LOGO_SRC = 'assets/logo-limtic.jpg'; // remplacer par assets/logo-limtic.svg dès réception
