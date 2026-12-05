import { IconName } from '../../shared/icon/icon';
import { AdminRole } from './admin-access.service';

/** Compteurs affichés en pastille dans le menu. */
export type NavCounter = 'pendingPublications' | 'myPendingPublications' | 'unreadMessages' | 'documentsToReview';

export interface NavItem {
  label: string;
  icon: IconName;
  link: string;
  exact?: boolean;
  counter?: NavCounter;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

const DASHBOARD: NavItem = { label: 'Tableau de bord', icon: 'dashboard', link: '/admin', exact: true };

const STAFF_MENU: NavSection[] = [
  { label: 'Principal', items: [DASHBOARD] },
  {
    label: 'Membres',
    items: [
      { label: 'Chercheurs', icon: 'users', link: '/admin/chercheurs' },
      { label: 'Doctorants', icon: 'cap', link: '/admin/doctorants' },
      { label: 'Mastériens', icon: 'book', link: '/admin/masteriens' },
      { label: 'Cadres', icon: 'briefcase', link: '/admin/cadres' },
      { label: 'Comptes', icon: 'idCard', link: '/admin/comptes' },
      { label: 'Établissements', icon: 'building', link: '/admin/etablissements' },
    ],
  },
  {
    label: 'Production scientifique',
    items: [
      { label: 'Publications', icon: 'file', link: '/admin/publications', counter: 'pendingPublications' },
      { label: 'Documents', icon: 'fileUp', link: '/admin/documents', counter: 'documentsToReview' },
      { label: 'Axes de recherche', icon: 'layers', link: '/admin/axes' },
      { label: 'Projets', icon: 'flask', link: '/admin/projets' },
    ],
  },
  {
    label: 'Rapport annuel',
    items: [{ label: 'Rapport d’activité', icon: 'chart', link: '/admin/rapport' }],
  },
  {
    label: 'Vie du laboratoire',
    items: [
      { label: 'Événements', icon: 'calendar', link: '/admin/evenements' },
      { label: 'Actualités', icon: 'news', link: '/admin/actualites' },
      { label: 'Page d’accueil', icon: 'home', link: '/admin/accueil' },
      { label: 'Messages', icon: 'inbox', link: '/admin/messages', counter: 'unreadMessages' },
    ],
  },
  {
    label: 'Système',
    items: [
      { label: 'Import de données', icon: 'upload', link: '/admin/import' },
      { label: 'Journal d’audit', icon: 'shield', link: '/admin/journal' },
      { label: 'Paramètres', icon: 'settings', link: '/admin/parametres' },
    ],
  },
];

const RESEARCHER_MENU: NavSection[] = [
  { label: 'Principal', items: [DASHBOARD] },
  {
    label: 'Mon espace',
    items: [
      { label: 'Mes publications', icon: 'file', link: '/admin/mes-publications', counter: 'myPendingPublications' },
      { label: 'Documents', icon: 'fileUp', link: '/admin/documents', counter: 'documentsToReview' },
      { label: 'Mes étudiants', icon: 'cap', link: '/admin/mes-etudiants' },
      { label: 'Mes projets', icon: 'flask', link: '/admin/projets' },
      { label: 'Rapport d’activité', icon: 'chart', link: '/admin/rapport' },
      { label: 'Mes événements et actualités', icon: 'news', link: '/admin/actualites' },
      { label: 'Mon compte', icon: 'user', link: '/admin/parametres/compte' },
    ],
  },
];

/** « Page d'accueil » reste réservée à l'administrateur (le back ne protège pas encore l'endpoint). */
const ADMIN_ONLY = new Set(['/admin/accueil']);

export function menuFor(role: AdminRole | null): NavSection[] {
  if (role === 'researcher') return RESEARCHER_MENU;
  if (role === 'director') {
    return STAFF_MENU.map(s => ({ ...s, items: s.items.filter(i => !ADMIN_ONLY.has(i.link)) }));
  }
  return role === 'admin' ? STAFF_MENU : [];
}

export function flatMenu(role: AdminRole | null): NavItem[] {
  return menuFor(role).flatMap(s => s.items);
}
