import { ResearchAxis, ResearcherPublication } from '../models/researcher.model';
import {
  Deliverable, DeliverableStatus, LegacyProject, LegacyProjectDto, ProjectFacets, ProjectMember, ProjectPage, ProjectPeriod, ProjectQuery,
  ProjectStats, ProjectStatus, ProjectType, ResearchProject, WorkPackage,
} from '../models/project.model';
import { normalize } from '../researchers/researcher-labels';
import { idFromSlug, slugWithId } from '../services/api/api-helpers';

export const PAGE_SIZE = 9;

export const TYPE_LABEL: Record<ProjectType, string> = {
  INTERNATIONAL: 'International',
  BILATERAL: 'Bilatéral',
  NATIONAL: 'National',
  INDUSTRIEL: 'Partenariat industriel',
};
export const PROJECT_TYPES = Object.keys(TYPE_LABEL) as ProjectType[];

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  A_VENIR: 'À venir',
  EN_COURS: 'En cours',
  TERMINE: 'Terminé',
  SUSPENDU: 'Suspendu',
};

export const DELIVERABLE_LABEL: Record<DeliverableStatus, string> = {
  A_FAIRE: 'À faire',
  EN_COURS: 'En cours',
  EN_REVUE: 'En revue',
  TERMINE: 'Terminé',
};
export const DELIVERABLE_STATUSES = Object.keys(DELIVERABLE_LABEL) as DeliverableStatus[];

/** Programmes européens : bandeau de financement avec l'emblème de l'UE. */
const EU_PROGRAMMES = ['prima', 'horizon', 'erasmus', 'h2020', 'eranet', 'era-net', 'interreg'];

export function isEuProgramme(programme: string | null): boolean {
  const p = normalize(programme ?? '');
  return EU_PROGRAMMES.some(k => p.includes(k));
}

export function slugify(s: string): string {
  return normalize(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);

/** Statut calculé à partir des dates (la fin est incluse). */
export function statusOf(p: Pick<ResearchProject, 'dateDebut' | 'dateFin' | 'suspendu'>, now: Date): ProjectStatus {
  if (p.suspendu) return 'SUSPENDU';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (day(p.dateDebut) > today) return 'A_VENIR';
  if (p.dateFin && day(p.dateFin) < today) return 'TERMINE';
  return 'EN_COURS';
}

/** Durée écoulée entre le début et la fin (%) ; `null` sans date de fin. */
export function elapsed(p: Pick<ResearchProject, 'dateDebut' | 'dateFin'>, now: Date): number | null {
  if (!p.dateFin) return null;
  const start = day(p.dateDebut).getTime();
  const end = day(p.dateFin).getTime();
  if (end <= start) return null;
  return Math.round(Math.min(1, Math.max(0, (now.getTime() - start) / (end - start))) * 100);
}

const NUMERIC = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const LONG = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const MONTH_YEAR = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' });

/** « 01/06/2024 » */
export const numericDate = (iso: string) => NUMERIC.format(day(iso));
/** « 1 juin 2024 » */
export const longDate = (iso: string) => LONG.format(day(iso));
/** « juin 2024 » */
export const monthYear = (iso: string) => MONTH_YEAR.format(day(iso));

/** « 01/06/2024 → 01/06/2027 » */
export function dateRange(p: Pick<ResearchProject, 'dateDebut' | 'dateFin'>): string {
  return p.dateFin ? `${numericDate(p.dateDebut)} → ${numericDate(p.dateFin)}` : `Depuis le ${numericDate(p.dateDebut)}`;
}

/** « 2024–2027 » */
export function years(p: Pick<ResearchProject, 'dateDebut' | 'dateFin'>): string {
  const a = p.dateDebut.slice(0, 4);
  const b = p.dateFin?.slice(0, 4);
  return !b ? `Depuis ${a}` : a === b ? a : `${a}–${b}`;
}

/** Texte brut d'une description riche (cartes, balises meta). Sans DOM : utilisable en SSR. */
export function plainText(html: string): string {
  return html
    .replace(/<\/(p|li|h\d)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export const fullName =(m: Pick<ProjectMember, 'prenom' | 'nom'>) => `${m.prenom} ${m.nom}`.trim();

export function memberLink(m: ProjectMember): string[] | null {
  if (!m.slug) return null;
  return m.type === 'DOCTORANT' ? ['/laboratoire/doctorants', m.slug] : ['/chercheurs', m.slug];
}

/** Coordinateur puis membres, sans doublon. */
export function team(p: ResearchProject): ProjectMember[] {
  const out = p.coordinateur ? [p.coordinateur] : [];
  for (const m of p.membres) if (!out.some(x => fullName(x) === fullName(m))) out.push(m);
  return out;
}

/** « Italie, Espagne, Égypte +3 » */
export function countriesLabel(p: ResearchProject, max = 3): string | null {
  const list = [...new Set(p.partenaires.map(x => x.pays))];
  if (!list.length) return null;
  return list.length > max ? `${list.slice(0, max).join(', ')} +${list.length - max}` : list.join(', ');
}

/** Étiquettes : axes, puis mots-clés. */
export function tagsOf(p: ResearchProject): string[] {
  return [...p.axes.map(a => a.nom), ...p.motsCles];
}

export function deliverables(p: ResearchProject): (Deliverable & { lot: WorkPackage })[] {
  return p.lots.flatMap(lot => lot.livrables.map(d => ({ ...d, lot })));
}

export function wpStatus(lot: WorkPackage, now: Date): 'A_VENIR' | 'EN_COURS' | 'TERMINE' {
  if (lot.avancement === 100) return 'TERMINE';
  if (lot.debut && day(lot.debut) > now) return 'A_VENIR';
  if (lot.fin && day(lot.fin) < now && lot.avancement === null) return 'TERMINE';
  return 'EN_COURS';
}

export function isOverdue(d: Deliverable, now: Date): boolean {
  return !!d.echeance && d.statut !== 'TERMINE' && day(d.echeance) < new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Projet complet à partir du format actuel du back (les champs absents restent vides). */
const PROJECT_TYPE_SET = new Set<string>(['INTERNATIONAL', 'BILATERAL', 'NATIONAL', 'INDUSTRIEL']);

/** Membre d'un projet du back : lien vers sa page publique (`{nom}-{prénom}-{id}`). */
function legacyMember(m: { type: 'CHERCHEUR' | 'DOCTORANT'; refId: number; prenom?: string | null; nom?: string | null; role: string | null }): ProjectMember {
  const prenom = m.prenom ?? '', nom = m.nom ?? '';
  return { id: m.refId, slug: slugWithId(`${nom} ${prenom}`, m.refId), prenom, nom, photoUrl: null, role: m.role, type: m.type };
}

/**
 * Projet de /api/moderateur/projects. `axes` : axes connus (id, nom) pour relier les noms enregistrés
 * dans `researchAxis` à leur page.
 */
export function fromLegacy(p: LegacyProject, axes: readonly { id: number; nom: string }[] = []): ResearchProject {
  const byName = new Map(axes.map(a => [normalize(a.nom), a]));
  const projectAxes: ResearchAxis[] = (p.researchAxis ?? '').split(',').map(n => n.trim()).filter(Boolean).map(nom => {
    const a = byName.get(normalize(nom));
    return a ? { slug: slugWithId(a.nom, a.id), nom: a.nom } : { slug: slugify(nom), nom };
  });
  const coordName = (p.coordinator ?? '').trim();
  const [cPrenom, ...cRest] = coordName.split(/\s+/);
  const coordinateur: ProjectMember | null = p.coordinateurId
    ? legacyMember({ type: 'CHERCHEUR', refId: p.coordinateurId, prenom: cPrenom, nom: cRest.join(' '), role: 'Coordination' })
    : coordName ? { slug: null, prenom: cPrenom, nom: cRest.join(' '), photoUrl: null, role: 'Coordination', type: 'CHERCHEUR' } : null;
  const budget = p.budget == null || p.budget === '' ? null : Number(p.budget);
  return {
    id: p.id,
    slug: `${slugify(p.acronyme || p.title) || 'projet'}-${p.id}`,
    titre: p.title,
    acronyme: p.acronyme || null,
    description: p.description ?? '',
    dateDebut: p.startDate,
    dateFin: p.endDate || null,
    featured: !!p.featured,
    // Un aperçu local (« blob: ») enregistré par erreur avant l'envoi des images ne mène nulle part : ignoré.
    imageUrl: p.imageUrl && !p.imageUrl.startsWith('blob:') ? p.imageUrl : null,
    projectUrl: p.projectUrl || null,
    type: p.type && PROJECT_TYPE_SET.has(p.type) ? (p.type as ProjectType) : null,
    programme: p.programme || null,
    financeur: p.funder || null,
    budget: budget != null && Number.isFinite(budget) ? budget : null,
    referenceConvention: p.referenceConvention || null,
    coordinateur,
    membres: (p.membres ?? []).map(legacyMember),
    participantsExternes: [],
    partenaires: (p.partenaires ?? []).map(x => ({
      etablissement: x.etablissement, pays: x.pays ?? '', codePays: null, logoUrl: null,
      role: x.role === 'COORDINATEUR' ? 'COORDINATEUR' as const : 'PARTENAIRE' as const,
    })),
    axes: projectAxes,
    motsCles: (p.technologies ?? '').split(/[,;]+/).map(t => t.trim()).filter(Boolean),
    objectifs: [],
    lots: [],
    publications: [],
    publicationIds: [],
    visibilite: 'PUBLIC',
    suspendu: false,
    archive: false,
    validation: p.statutValidation ?? null,
    motifRejet: p.motifRejet ?? null,
    modifiable: p.modifiable ?? null,
  };
}

/** Corps de POST/PUT /api/moderateur/projects : tous les champs enregistrés par le back (BUG-21). */
export function toLegacyDto(p: ResearchProject, imageUrl: string | null): LegacyProjectDto {
  const ref = (m: ProjectMember) => m.id ?? (m.slug ? idFromSlug(m.slug) : null);
  return {
    title: p.titre, description: p.description, startDate: p.dateDebut, endDate: p.dateFin, featured: p.featured,
    imageUrl, technologies: p.motsCles.join(', '), projectUrl: p.projectUrl,
    acronyme: p.acronyme, type: p.type, funder: p.financeur ?? null, programme: p.programme, referenceConvention: p.referenceConvention,
    budget: p.budget ?? null,
    coordinator: p.coordinateur ? `${p.coordinateur.prenom} ${p.coordinateur.nom}`.trim() : null,
    coordinateurId: p.coordinateur ? ref(p.coordinateur) : null,
    researchAxis: p.axes.map(a => a.nom).join(', ') || null,
    partenaires: p.partenaires.filter(x => x.etablissement.trim()).map(x => ({ etablissement: x.etablissement.trim(), pays: x.pays.trim() || null, role: x.role })),
    membres: p.membres.flatMap(m => {
      const refId = ref(m);
      return refId == null ? [] : [{ type: m.type, refId, role: m.role }];
    }),
  };
}

/** Projet sans champ manquant : le serveur peut omettre les listes vides. */
export function normalizeProject(p: Partial<ResearchProject> & Pick<ResearchProject, 'id' | 'titre' | 'dateDebut'>): ResearchProject {
  const out: ResearchProject = {
    slug: `${slugify(p.acronyme || p.titre)}-${p.id}`, acronyme: null, description: '', dateFin: null, featured: false,
    imageUrl: null, projectUrl: null, type: null, programme: null, referenceConvention: null, coordinateur: null,
    membres: [], participantsExternes: [], partenaires: [], axes: [], motsCles: [], objectifs: [], lots: [],
    publications: [] as ResearcherPublication[], publicationIds: [], visibilite: 'PUBLIC', suspendu: false, archive: false,
    ...p,
  };
  if (!p.publicationIds) out.publicationIds = out.publications.map(x => x.id);
  return out;
}

const PERIOD_STATUS: Record<Exclude<ProjectPeriod, 'tous'>, ProjectStatus> = {
  'en-cours': 'EN_COURS', 'a-venir': 'A_VENIR', termines: 'TERMINE',
};

/** Filtres, tri et pagination côté navigateur (données actuelles du back et données fictives). */
export function queryProjects(all: ResearchProject[], q: ProjectQuery, now = new Date()): ProjectPage {
  const visible = all.filter(p => p.visibilite === 'PUBLIC' && !p.archive);
  const text = normalize(q.q.trim());
  const items = visible.filter(p =>
    (q.statut === 'tous' || statusOf(p, now) === PERIOD_STATUS[q.statut])
    && (!q.type || p.type === q.type)
    && (!q.programme || p.programme === q.programme)
    && (!q.axe || p.axes.some(a => a.slug === q.axe))
    && (!q.annee || p.dateDebut.startsWith(q.annee))
    && (!q.pays || p.partenaires.some(x => x.pays === q.pays))
    && (!text || normalize([p.titre, p.acronyme, p.programme, ...p.motsCles, ...p.axes.map(a => a.nom)].join(' ')).includes(text)));
  const sorted = [...items].sort((a, b) =>
    q.tri === 'titre' ? (a.acronyme || a.titre).localeCompare(b.acronyme || b.titre, 'fr')
      : q.tri === 'fin' ? (a.dateFin ?? '9999').localeCompare(b.dateFin ?? '9999')
        : b.dateDebut.localeCompare(a.dateDebut));
  return { items: sorted.slice((q.page - 1) * PAGE_SIZE, q.page * PAGE_SIZE), total: sorted.length, page: q.page, facettes: facetsOf(visible) };
}

export function facetsOf(list: ResearchProject[]): ProjectFacets {
  const axes = new Map(list.flatMap(p => p.axes).map(a => [a.slug, a]));
  return {
    programmes: [...new Set(list.map(p => p.programme).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'fr')),
    pays: [...new Set(list.flatMap(p => p.partenaires.map(x => x.pays)))].sort((a, b) => a.localeCompare(b, 'fr')),
    annees: [...new Set(list.map(p => Number(p.dateDebut.slice(0, 4))))].sort((a, b) => b - a),
    axes: [...axes.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
  };
}

/**
 * Chiffres de l'accueil calculés à partir de la liste. Un chiffre dont la donnée
 * n'est renseignée sur aucun projet vaut `null` (carte masquée), jamais 0 par défaut.
 */
export function statsOf(list: ResearchProject[], now = new Date()): ProjectStats {
  const visible = list.filter(p => p.visibilite === 'PUBLIC' && !p.archive);
  if (!visible.length) return { enCours: null, internationaux: null, paysPartenaires: null, termines: null };
  const typed = visible.some(p => p.type);
  const countries = new Set(visible.flatMap(p => p.partenaires.map(x => x.codePays ?? x.pays)).filter(c => c !== 'TN' && c !== 'Tunisie'));
  return {
    enCours: visible.filter(p => statusOf(p, now) === 'EN_COURS').length,
    internationaux: typed ? visible.filter(p => p.type === 'INTERNATIONAL' || p.type === 'BILATERAL').length : null,
    paysPartenaires: countries.size || null,
    termines: visible.filter(p => statusOf(p, now) === 'TERMINE').length,
  };
}

/** Accueil : projets mis en avant, puis les plus récents (6 au plus). */
export function homeSelection(list: ResearchProject[]): ResearchProject[] {
  const visible = list.filter(p => p.visibilite === 'PUBLIC' && !p.archive);
  const recent = (a: ResearchProject, b: ResearchProject) => b.dateDebut.localeCompare(a.dateDebut);
  return [...visible.filter(p => p.featured).sort(recent), ...visible.filter(p => !p.featured).sort(recent)].slice(0, 6);
}

/** Même axe ou même programme, puis les plus récents. */
export function relatedOf(list: ResearchProject[], p: ResearchProject, max = 3): ResearchProject[] {
  const score = (x: ResearchProject) =>
    (x.axes.some(a => p.axes.some(b => b.slug === a.slug)) ? 2 : 0) + (x.programme && x.programme === p.programme ? 1 : 0);
  return list
    .filter(x => x.id !== p.id && x.visibilite === 'PUBLIC' && !x.archive)
    .sort((a, b) => score(b) - score(a) || b.dateDebut.localeCompare(a.dateDebut))
    .slice(0, max);
}

/** Les livrables internes ne sortent pas de l'administration. */
export function publicView(p: ResearchProject): ResearchProject {
  return { ...p, lots: p.lots.map(l => ({ ...l, livrables: l.livrables.filter(d => d.public) })) };
}
