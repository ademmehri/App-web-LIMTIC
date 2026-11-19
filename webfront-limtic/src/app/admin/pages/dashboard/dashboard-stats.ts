import { AuditAction, AuditEntity, AuditEntry } from '../../../models/audit.model';
import { Chercheur } from '../../../models/moderator.model';
import { PublicationResponse } from '../../../models/publication.model';
import { IconName } from '../../../shared/icon/icon';
import { ActivityItem, ActivityTone } from '../../widgets/activity-feed/activity-feed';
import { ChartBucket, ChartSeries, DonutSlice, toSlices } from '../../widgets/chart.types';

export type PubKind = 'revue' | 'conference' | 'chapitre' | 'autre';

export const PUB_SERIES: ChartSeries[] = [
  { key: 'revue', label: 'Articles de revue', tone: '1' },
  { key: 'conference', label: 'Conférences', tone: '2' },
  { key: 'chapitre', label: 'Chapitres d’ouvrage', tone: '3' },
  { key: 'autre', label: 'Autre ou non renseigné', tone: 'other' },
];

export function kindOf(p: PublicationResponse): PubKind {
  switch (p.type) {
    case 'REVUE': return 'revue';
    case 'CONFERENCE_INTERNATIONALE':
    case 'CONFERENCE_NATIONALE': return 'conference';
    case 'CHAPITRE': return 'chapitre';
    default: return 'autre';
  }
}

const emptyValues = (): Record<PubKind, number> => ({ revue: 0, conference: 0, chapitre: 0, autre: 0 });

/** Publications par année de publication (8 dernières années couvertes, années vides incluses). */
export function byYear(pubs: PublicationResponse[]): ChartBucket[] {
  const years = pubs.map(p => p.anneePublication).filter(y => Number.isFinite(y) && y > 1900);
  if (years.length === 0) return [];
  const last = Math.max(...years);
  const first = Math.max(Math.min(...years), last - 7);
  const buckets = new Map<number, Record<PubKind, number>>();
  for (let y = first; y <= last; y++) buckets.set(y, emptyValues());
  for (const p of pubs) {
    const bucket = buckets.get(p.anneePublication);
    if (bucket) bucket[kindOf(p)]++;
  }
  return [...buckets].map(([y, values]) => ({ label: String(y), longLabel: String(y), values }));
}

const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const MONTH_LONG = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

/** Dépôts des 12 derniers mois (date de création de la fiche). */
export function byMonth(pubs: PublicationResponse[], now = new Date()): ChartBucket[] {
  const keys: { key: string; date: Date }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push({ key: `${d.getFullYear()}-${d.getMonth()}`, date: d });
  }
  const buckets = new Map(keys.map(k => [k.key, emptyValues()]));
  for (const p of pubs) {
    const d = new Date(p.dateCreation);
    if (Number.isNaN(d.getTime())) continue;
    const bucket = buckets.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (bucket) bucket[kindOf(p)]++;
  }
  return keys.map(k => {
    const long = MONTH_LONG.format(k.date);
    return { label: MONTH.format(k.date).replace('.', ''), longLabel: long.charAt(0).toUpperCase() + long.slice(1), values: buckets.get(k.key)! };
  });
}

/** Répartition des publications par axe, si le back renseigne `axes`. */
export function publicationAxes(pubs: PublicationResponse[]): DonutSlice[] {
  const counts = new Map<string, { label: string; value: number }>();
  for (const p of pubs) {
    for (const a of p.axes ?? []) {
      const c = counts.get(String(a.id)) ?? { label: a.nom, value: 0 };
      c.value++;
      counts.set(String(a.id), c);
    }
  }
  return toSlices([...counts].map(([key, c]) => ({ key, ...c })));
}

/** Rattachements des chercheurs aux axes de recherche (entité « domaine » côté back). */
export function researcherAxes(chercheurs: Chercheur[]): DonutSlice[] {
  const counts = new Map<string, { label: string; value: number }>();
  for (const c of chercheurs) {
    for (const d of c.domaines ?? []) {
      const e = counts.get(String(d.id)) ?? { label: d.nom, value: 0 };
      e.value++;
      counts.set(String(d.id), e);
    }
  }
  return toSlices([...counts].map(([key, c]) => ({ key, ...c })));
}

/** Chercheurs ayant au moins une publication (calcul repris de l'ancien tableau de bord). */
export function activeResearchers(chercheurs: Chercheur[], pubs: PublicationResponse[]): number {
  const authors = new Set(pubs.map(p => p.compteId));
  return chercheurs.filter(c => authors.has(c.compte?.id)).length;
}

const ACTION: Record<AuditAction, { label: string; tone: ActivityTone }> = {
  CREATION: { label: 'Création', tone: 'teal' },
  MODIFICATION: { label: 'Modification', tone: 'info' },
  SUPPRESSION: { label: 'Suppression', tone: 'danger' },
  VALIDATION: { label: 'Validation', tone: 'success' },
  REJET: { label: 'Rejet', tone: 'warning' },
  CONNEXION: { label: 'Connexion', tone: 'neutral' },
};

const ENTITY: Record<AuditEntity, { icon: IconName; noun: string }> = {
  PUBLICATION: { icon: 'file', noun: 'Publication' },
  CHERCHEUR: { icon: 'user', noun: 'Chercheur' },
  DOCTORANT: { icon: 'cap', noun: 'Doctorant' },
  MASTERIEN: { icon: 'book', noun: 'Mastérien' },
  CADRE: { icon: 'briefcase', noun: 'Cadre' },
  COMPTE: { icon: 'idCard', noun: 'Compte' },
  EVENEMENT: { icon: 'calendar', noun: 'Événement' },
  ACTUALITE: { icon: 'news', noun: 'Actualité' },
  AXE: { icon: 'layers', noun: 'Axe de recherche' },
  PROJET: { icon: 'flask', noun: 'Projet' },
  PARAMETRES: { icon: 'settings', noun: 'Paramètres' },
};

export function fromAudit(entries: AuditEntry[]): ActivityItem[] {
  return entries.map(e => ({
    key: `a${e.id}`,
    icon: ENTITY[e.entite]?.icon ?? 'info',
    label: `${ENTITY[e.entite]?.noun ?? e.entite} · ${e.libelle}`,
    author: e.auteur,
    date: e.date,
    kind: ACTION[e.action]?.label ?? e.action,
    tone: ACTION[e.action]?.tone ?? 'neutral',
  }));
}

const STATUS: Record<string, { label: string; tone: ActivityTone }> = {
  PUBLIEE: { label: 'Validée', tone: 'success' },
  EN_ATTENTE: { label: 'En attente', tone: 'warning' },
  REJETEE: { label: 'Rejetée', tone: 'danger' },
};

/**
 * Activité reconstituée à partir des données réelles (dépôts de publications,
 * créations de fiches) quand le journal d'audit n'est pas disponible.
 */
export function derivedActivity(pubs: PublicationResponse[], chercheurs: Chercheur[], limit = 5): ActivityItem[] {
  const fromPubs: ActivityItem[] = pubs.map(p => ({
    key: `p${p.id}`,
    icon: 'file',
    label: `Publication déposée · ${p.titre}`,
    author: [p.comptePrenom, p.compteNom].filter(Boolean).join(' ') || p.auteurNomComplet || '—',
    date: p.dateCreation,
    kind: STATUS[p.statut]?.label ?? p.statut,
    tone: STATUS[p.statut]?.tone ?? 'neutral',
  }));
  const fromPeople: ActivityItem[] = chercheurs.map(c => ({
    key: `c${c.id}`,
    icon: 'user',
    label: `Fiche chercheur créée · ${c.compte?.prenom ?? ''} ${c.compte?.nom ?? ''}`.trim(),
    author: c.institution || '—',
    date: c.dateCreation,
    kind: 'Création',
    tone: 'teal',
  }));
  return [...fromPubs, ...fromPeople]
    .filter(a => !Number.isNaN(new Date(a.date).getTime()))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, limit);
}
