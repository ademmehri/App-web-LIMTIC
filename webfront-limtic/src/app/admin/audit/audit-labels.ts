import { AuditAction, AuditEntity, AuditOrigin, AuditRole } from '../../models/audit.model';
import { IconName } from '../../shared/icon/icon';
import { PillTone } from '../ui/status-pill/status-pill';

export const AUDIT_ACTIONS: Record<AuditAction, { label: string; tone: PillTone }> = {
  CREATION: { label: 'Création', tone: 'success' },
  MODIFICATION: { label: 'Modification', tone: 'info' },
  SUPPRESSION: { label: 'Suppression', tone: 'danger' },
  VALIDATION: { label: 'Validation', tone: 'forest' },
  REJET: { label: 'Rejet', tone: 'warning' },
  CONNEXION: { label: 'Connexion', tone: 'neutral' },
  EXPORT: { label: 'Export', tone: 'teal' },
  TELECHARGEMENT: { label: 'Téléchargement', tone: 'teal' },
  IMPORT: { label: 'Import', tone: 'teal' },
  RAPPORT: { label: 'Génération de rapport', tone: 'forest' },
};

export const AUDIT_ENTITIES: Record<AuditEntity, { label: string; icon: IconName; route: string | null }> = {
  CHERCHEUR: { label: 'Chercheur', icon: 'user', route: '/admin/chercheurs' },
  DOCTORANT: { label: 'Doctorant', icon: 'cap', route: '/admin/doctorants' },
  MASTERIEN: { label: 'Mastérien', icon: 'book', route: '/admin/masteriens' },
  CADRE: { label: 'Cadre', icon: 'briefcase', route: '/admin/cadres' },
  PUBLICATION: { label: 'Publication', icon: 'file', route: '/admin/publications' },
  EVENEMENT: { label: 'Événement', icon: 'calendar', route: '/admin/evenements' },
  PROJET: { label: 'Projet', icon: 'flask', route: '/admin/projets' },
  AXE: { label: 'Axe', icon: 'layers', route: '/admin/axes' },
  COMPTE: { label: 'Compte', icon: 'idCard', route: '/admin/comptes' },
  RAPPORT: { label: 'Rapport', icon: 'chart', route: null },
  PARAMETRES: { label: 'Paramètres', icon: 'settings', route: '/admin/parametres' },
  ACTUALITE: { label: 'Actualité', icon: 'news', route: '/admin/actualites' },
  MESSAGE: { label: 'Message de contact', icon: 'inbox', route: '/admin/messages' },
};

/** Types proposés dans le filtre (dans l'ordre de la charte). */
export const FILTER_ENTITIES: AuditEntity[] = [
  'CHERCHEUR', 'DOCTORANT', 'MASTERIEN', 'CADRE', 'PUBLICATION', 'EVENEMENT', 'PROJET', 'AXE', 'COMPTE', 'RAPPORT', 'PARAMETRES', 'ACTUALITE', 'MESSAGE',
];

export const AUDIT_ORIGINS: Record<AuditOrigin, string> = {
  BACK_OFFICE: 'Back‑office',
  IMPORT: 'Import',
  SYSTEME: 'Système',
};

export const AUDIT_ROLES: Record<AuditRole, string> = {
  ADMIN: 'Administrateur',
  DIRECTEUR: 'Directeur',
  CHERCHEUR: 'Chercheur',
  SYSTEME: 'Système',
};

/** Entités dont la fiche se modifie à une adresse propre (`/admin/axes/12`). */
const DETAIL_ROUTES: Partial<Record<AuditEntity, string>> = {
  AXE: '/admin/axes',
  EVENEMENT: '/admin/evenements',
};

/**
 * Lien vers l'élément dans l'administration, ou `null` s'il n'existe plus.
 * Sans page propre, le tableau correspondant s'ouvre filtré sur son nom.
 */
export function entityLink(entity: AuditEntity, id: number | string | null | undefined, label: string): { link: string; params: Record<string, string> } | null {
  if (id === null || id === undefined) return null;
  const detail = DETAIL_ROUTES[entity];
  if (detail) return { link: `${detail}/${id}`, params: {} };
  const route = AUDIT_ENTITIES[entity]?.route;
  return route ? { link: route, params: { q: label } } : null;
}

const TZ = 'Africa/Tunis';
const SHORT = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const LONG = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const PARTS = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** « 15/10/2026 10h30 » */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return SHORT.format(d).replace(/(\d{2}):(\d{2})$/, '$1h$2');
}

/** « 15/10/2026 à 10:30:12, heure de Tunis » */
export function formatExact(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : `${LONG.format(d).replace(' ', ' à ')}, heure de Tunis`;
}

/** Date du jour à Tunis, AAAA-MM-JJ. */
export function tunisDay(d = new Date()): string {
  const p = Object.fromEntries(PARTS.formatToParts(d).map(x => [x.type, x.value]));
  return `${p['year']}-${p['month']}-${p['day']}`;
}

/** CIN masqué : seuls les 4 derniers chiffres restent visibles. */
export function maskCin(value: unknown): string {
  const s = String(value ?? '').trim();
  if (!s) return '';
  if (s.includes('•')) return s;
  const digits = s.replace(/\D/g, '');
  return `•••• ${digits.slice(-4) || '····'}`;
}
