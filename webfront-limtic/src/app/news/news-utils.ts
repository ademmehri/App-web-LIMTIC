import { News, NewsDto, NewsType } from '../models/moderator.model';
import {
  NewsAuthor, NewsCategory, NewsDraft, NewsFacets, NewsItem, NewsLinkType, NewsPage, NewsQuery, NewsStatus, NewsSummary,
} from '../models/news.model';
import { articleText, sanitizeArticle, toArticleHtml } from './news-rich-text';

export const PAGE_SIZE = 12;
export const TITLE_MAX = 120;
export const LEAD_MAX = 220;

export const STATUS_LABEL: Record<NewsStatus, string> = {
  PUBLIEE: 'Publiée',
  BROUILLON: 'Brouillon',
  PROGRAMMEE: 'Programmée',
  EN_ATTENTE: 'En attente',
  REJETEE: 'Rejetée',
};

export const LINK_LABEL: Record<NewsLinkType, string> = {
  PUBLICATION: 'Publication',
  PROJET: 'Projet',
  EVENEMENT: 'Événement',
  CHERCHEUR: 'Chercheur',
};

export const LINK_ROUTE: Record<NewsLinkType, string> = {
  PUBLICATION: '/publications',
  PROJET: '/projets',
  EVENEMENT: '/evenements',
  CHERCHEUR: '/chercheurs',
};

/** Catégories de l'ancien modèle (`type` de /api/moderateur/news). */
export const LEGACY_CATEGORIES: NewsCategory[] = [
  { slug: 'ACTUALITY', nom: 'Actualité' },
  { slug: 'ANNOUNCEMENT', nom: 'Annonce' },
];

/** Slug de 80 caractères au plus, coupé entre deux mots. */
export function slugify(s: string): string {
  const full = s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (full.length <= 80) return full;
  const cut = full.slice(0, 81);
  return cut.slice(0, cut.lastIndexOf('-') > 0 ? cut.lastIndexOf('-') : 80);
}

export const normalize = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** Chapeau calculé (ancien modèle, sans chapeau) : début du texte, coupé au mot. */
export function leadFrom(html: string, max = LEAD_MAX): string {
  const text = articleText(html);
  if (text.length <= max) return text;
  return text.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

export function authorName(a: Pick<NewsAuthor, 'prenom' | 'nom'> | null | undefined): string {
  return a ? `${a.prenom} ${a.nom}`.trim() : '';
}

const HONORIFIC: Partial<Record<string, string>> = { PR: 'Pr.', MC: 'Dr.', MT: 'Dr.', MA: 'Dr.' };

/** « Pr. Leïla Haddad » : titre d'usage selon le grade, s'il est connu. */
export function authorLabel(a: NewsAuthor | null | undefined): string {
  if (!a) return '';
  const title = a.grade ? HONORIFIC[a.grade] : undefined;
  return [title, authorName(a)].filter(Boolean).join(' ');
}

/** Statut affiché : une actualité programmée dont la date est passée est publiée. */
export function effectiveStatus(n: Pick<NewsSummary, 'statut' | 'datePublication'>, now = new Date()): NewsStatus {
  if (n.statut === 'PROGRAMMEE' && n.datePublication && new Date(n.datePublication) <= now) return 'PUBLIEE';
  return n.statut;
}

export const isPublic = (n: NewsSummary, now = new Date()) => effectiveStatus(n, now) === 'PUBLIEE';

/** Date affichée sur les cartes : publication, sinon création. */
export const displayDate = (n: Pick<NewsSummary, 'datePublication' | 'createdAt'>) => n.datePublication ?? n.createdAt;

const SHORT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Tunis' });
const LONG = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tunis' });
const WITH_TIME = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Tunis',
});

/** « 15 nov. 2026 » */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : SHORT.format(d);
}

/** « 15 novembre 2026 » */
export function longDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : LONG.format(d);
}

/** « 15 nov. 2026, 09:30 » */
export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : WITH_TIME.format(d);
}

const year = (n: NewsSummary) => new Date(displayDate(n)).getFullYear();
const byDateDesc = (a: NewsSummary, b: NewsSummary) => displayDate(b).localeCompare(displayDate(a));

/** Actualités publiques, des plus récentes aux plus anciennes. */
export function publicList<T extends NewsSummary>(list: T[], now = new Date()): T[] {
  return list.filter(n => isPublic(n, now)).sort(byDateDesc);
}

export function facetsOf(list: NewsSummary[]): NewsFacets {
  const cats = new Map<string, NewsCategory>();
  const axes = new Map<string, { slug: string; nom: string }>();
  const years = new Set<number>();
  for (const n of list) {
    if (n.categorie) cats.set(n.categorie.slug, n.categorie);
    if (n.axe) axes.set(n.axe.slug, n.axe);
    years.add(year(n));
  }
  return {
    categories: [...cats.values()],
    axes: [...axes.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    annees: [...years].filter(y => !isNaN(y)).sort((a, b) => b - a),
  };
}

export function matchesQuery(n: NewsSummary, q: string): boolean {
  const terms = normalize(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = normalize([n.titre, n.chapeau, n.categorie?.nom, n.axe?.nom, authorName(n.auteur)].join(' '));
  return terms.every(t => hay.includes(t));
}

/** Filtrage et pagination côté navigateur (données fictives et ancien endpoint). */
export function queryNews(all: NewsSummary[], q: NewsQuery, categories?: NewsCategory[], now = new Date()): NewsPage {
  const visible = publicList(all, now);
  const items = visible.filter(n =>
    (!q.categorie || n.categorie?.slug === q.categorie)
    && (!q.axe || n.axe?.slug === q.axe)
    && (!q.annee || String(year(n)) === q.annee)
    && matchesQuery(n, q.q));
  const facets = facetsOf(visible);
  if (categories?.length) facets.categories = categories;
  const page = Math.max(1, q.page);
  return { items: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total: items.length, page, taille: PAGE_SIZE, facettes: facets };
}

/** À la une : l'actualité marquée, sinon la plus récente, puis les suivantes par date. */
export function homeSelection<T extends NewsSummary>(all: T[], count = 4, now = new Date()): T[] {
  const list = publicList(all, now);
  const featured = list.find(n => n.aLaUne) ?? list[0];
  if (!featured) return [];
  return [featured, ...list.filter(n => n !== featured)].slice(0, count);
}

/** Actualités liées : même catégorie ou même axe, puis les plus récentes. */
export function relatedOf<T extends NewsSummary>(all: T[], slug: string, count = 3, now = new Date()): T[] {
  const list = publicList(all, now);
  const current = list.find(n => n.slug === slug);
  const others = list.filter(n => n.slug !== slug);
  if (!current) return others.slice(0, count);
  const score = (n: NewsSummary) =>
    (current.categorie && n.categorie?.slug === current.categorie.slug ? 2 : 0) + (current.axe && n.axe?.slug === current.axe.slug ? 1 : 0);
  return [...others].sort((a, b) => score(b) - score(a) || byDateDesc(a, b)).slice(0, count);
}

export function summaryOf(n: NewsItem): NewsSummary {
  const { contenu: _c, elementLie: _e, motifRejet: _m, ...rest } = n;
  return rest;
}

// ── Ancien modèle (/api/moderateur/news) ────────────────────────────

const TYPE_TO_CATEGORY = new Map(LEGACY_CATEGORIES.map(c => [c.slug, c]));

/** `slug` calculé : titre + identifiant (« prix-de-la-meilleure-these-12 »). */
export function legacySlug(n: Pick<News, 'id' | 'title'>): string {
  return `${slugify(n.title) || 'actualite'}-${n.id}`;
}

export function fromLegacy(n: News): NewsItem {
  const contenu = toArticleHtml(n.content);
  return {
    id: n.id,
    slug: legacySlug(n),
    titre: n.title,
    chapeau: leadFrom(contenu),
    contenu,
    categorie: TYPE_TO_CATEGORY.get(n.type) ?? null,
    axe: null,
    elementLie: null,
    image: n.imageUrl ? { url: n.imageUrl, alt: n.imageAlt ?? '', legende: n.imageLegende ?? null, credit: n.imageCredit ?? null } : null,
    auteur: n.author || n.authorNom || n.authorPrenom
      ? { slug: null, prenom: n.author?.prenom ?? n.authorPrenom ?? '', nom: n.author?.nom ?? n.authorNom ?? '', grade: null, photoUrl: null }
      : null,
    aLaUne: false,
    statut: n.statut ?? (n.published ? 'PUBLIEE' : 'BROUILLON'),
    datePublication: n.published ? n.dateValidation ?? n.createdAt ?? null : null,
    createdAt: n.createdAt ?? '',
    updatedAt: null,
    motifRejet: n.statut === 'REJETEE' ? n.motifRejet ?? null : null,
  };
}

export function toLegacyDto(d: NewsDraft): NewsDto {
  return {
    title: d.titre.trim(),
    content: sanitizeArticle(d.contenu),
    type: (TYPE_TO_CATEGORY.has(d.categorie) ? d.categorie : 'ACTUALITY') as NewsType,
    // « Publier » (administration) ou « Soumettre » (chercheur) : le back décide (PUBLIEE ou EN_ATTENTE).
    published: d.statut === 'PUBLIEE' || d.statut === 'EN_ATTENTE',
    // Image déjà enregistrée : conservée (une adresse vide ou un aperçu local n'est pas envoyé).
    imageUrl: d.image?.url && !d.image.url.startsWith('blob:') ? d.image.url : null,
    imageAlt: d.image?.alt.trim() || null,
    imageLegende: d.image?.legende?.trim() || null,
    imageCredit: d.image?.credit?.trim() || null,
  };
}

export function blankDraft(): NewsDraft {
  return {
    id: null, titre: '', slug: '', chapeau: '', contenu: '', categorie: '', axe: '', elementLie: null, image: null,
    auteur: null, aLaUne: false, statut: 'BROUILLON', datePublication: null,
  };
}

export function draftOf(n: NewsItem): NewsDraft {
  return {
    id: n.id, titre: n.titre, slug: n.slug, chapeau: n.chapeau, contenu: n.contenu, categorie: n.categorie?.slug ?? '',
    axe: n.axe?.slug ?? '', elementLie: n.elementLie, image: n.image, auteur: n.auteur?.slug ?? null, aLaUne: n.aLaUne,
    statut: n.statut === 'REJETEE' ? 'BROUILLON' : n.statut, datePublication: n.datePublication,
  };
}
