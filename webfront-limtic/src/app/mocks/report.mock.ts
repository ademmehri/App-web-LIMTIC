/**
 * JEU DE DONNÉES FICTIF — développement uniquement (`environment.useMocks`).
 * Les lignes des rubriques sont tirées des autres jeux fictifs (chercheurs, doctorants, mastériens,
 * cadres, publications, événements, projets) : avancement, activité, tâches, contrôles et
 * récapitulatif en sont tous dérivés, avec les règles de `report-rules.ts`. Rien n'est saisi à la main
 * hormis les dates de campagne, deux conventions et les versions générées.
 * 2025 : campagne clôturée (rapport importé), toutes les lignes validées. 2026 : saisie ouverte.
 */
import {
  ActivityWeek, CampaignStatus, RecordEvent, ReminderRequest, ReportCampaign, ReportChecks, ReportEvent, ReportProgress, ReportSummary,
  ReportTask, ReportVersion, SectionCode, SectionOwner,
} from '../models/report.model';
import { RuleSources, computeSummary } from '../report/report-rules';
import { SECTIONS, isDone, stateOf } from '../report/report-sections';
import { Doctorant, Masterien } from '../models/student.model';
import { PEOPLE, mockAllPublications } from './researchers.mock';
import { mockAdminList as mockStudents } from './students.mock';
import { mockCadres } from './cadres.mock';
import { mockAdminEvents } from './events.mock';
import { mockAdminList as mockProjects } from './projects.mock';
import { pushAudit } from './audit.mock';

type LineStatus = 'BROUILLON' | 'SOUMIS' | 'VALIDE' | 'REJETE';

interface Line {
  id: string;
  section: SectionCode;
  element: string;
  owner: string;
  status: LineStatus;
  created: string;
  validated: string | null;
  motif: string | null;
  /** Clé de l'élément source (calcul du récapitulatif sur les seules lignes validées). */
  ref: string;
  submitted: string | null;
  /** Personne concernée (doctorant, chercheur…), `null` pour une publication, un événement… */
  person: string | null;
  axe: string | null;
  /** Valeurs saisies (rubriques propres au rapport : F2, F8, F10, F11, F12, F16, F18). */
  valeurs?: Record<string, string | null> | null;
  validator?: string | null;
  /** Changements d'état faits pendant la session (historique). */
  history?: RecordEvent[];
}

const person = (slug: string): SectionOwner => {
  const p = PEOPLE.find(x => x.slug === slug)!;
  return { nom: `${p.prenom} ${p.nom}`, slug };
};

export const OWNERS: Partial<Record<SectionCode, SectionOwner>> = {
  F1: person('karim-mansouri'), F2: person('leila-haddad'), F3: person('nadia-chaabane'), F4: person('hichem-trabelsi'),
  F5: person('walid-jlassi'), F6: person('sonia-ferchichi'), F7: person('leila-haddad'), F8: person('olfa-mejri'),
  F9: person('olfa-mejri'), F10: person('mehdi-bouaziz'), F11: person('mehdi-bouaziz'), F12: person('nadia-chaabane'),
  F13: person('hichem-trabelsi'), F14: person('sonia-ferchichi'), F15: person('amira-gharbi'), F16: person('karim-mansouri'),
  F17: person('rim-saidi'), F18: person('karim-mansouri'),
};

/** Responsables par année : modifiables dans les paramètres de la campagne. */
const RESPONSABLES = new Map<number, Map<SectionCode, SectionOwner | null>>();
export function ownersOf(year: number): Map<SectionCode, SectionOwner | null> {
  if (!RESPONSABLES.has(year)) RESPONSABLES.set(year, new Map(SECTIONS.map(s => [s.code, OWNERS[s.code] ?? null])));
  return RESPONSABLES.get(year)!;
}

const MOTIFS = [
  'Date de soutenance manquante : la compléter avant validation.',
  'Doublon d’une ligne déjà saisie dans la rubrique.',
  'Revue non indexée : à déplacer vers une autre rubrique.',
];

/** Conventions signées par le laboratoire (seules données propres à ce jeu). */
export const CONVENTIONS = [
  { nom: 'Convention de coopération avec une université méditerranéenne', dateSignature: '2025-03-12', dateFin: '2028-03-11' },
  { nom: 'Accord de partenariat avec un service hospitalier', dateSignature: '2026-02-02', dateFin: null },
];

export const CAMPAIGNS: ReportCampaign[] = [
  { annee: 2025, statut: 'CLOTUREE', ouverture: '2025-10-06', finSaisie: '2025-12-05', arreteBudget: '2025-10-31', finRevue: '2025-12-19', cloturePrevue: '2026-01-15', cloture: '2026-01-20', verrouillee: true },
  { annee: 2026, statut: 'SAISIE', ouverture: '2026-10-05', finSaisie: '2026-12-03', arreteBudget: '2026-10-31', finRevue: '2026-12-18', cloturePrevue: '2027-01-15', cloture: null, verrouillee: false },
];
export const NEANT: Record<number, Set<SectionCode>> = { 2025: new Set(['F10', 'F11']), 2026: new Set(['F10', 'F11']) };

const short = (prenom: string, nom: string) => `${prenom.charAt(0)}. ${nom}`;
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const day = (iso: string, plus: number) => {
  const d = new Date(`${iso}T09:00:00Z`);
  d.setUTCDate(d.getUTCDate() + plus);
  return d.toISOString();
};
const todayIso = () => new Date().toISOString().slice(0, 10);

interface Sources {
  rules: RuleSources;
  /** Éléments par rubrique : [clé, libellé, auteur de la saisie, personne concernée, axe]. */
  items: Partial<Record<SectionCode, [string, string, string, (string | null)?, (string | null)?][]>>;
}

function sources(year: number): Sources {
  const y = String(year);
  const end = `${year}-12-31`;
  const start = `${year}-01-01`;
  const doctorants = mockStudents('doctorants') as (Doctorant & { id: number })[];
  const masteriens = mockStudents('masteriens') as (Masterien & { id: number })[];
  const enrolled = <T extends { dateInscription: string; dateSoutenance: string | null }>(l: T[]) =>
    l.filter(s => s.dateInscription <= end && (!s.dateSoutenance || s.dateSoutenance >= start));
  const chercheurs = PEOPLE.filter(p => (p.statut ?? 'ACTIF') === 'ACTIF');
  const pubs = mockAllPublications().filter(p => p.date.slice(0, 4) === y);
  const events = mockAdminEvents().filter(e => e.organiseParLabo && e.type !== 'SOUTENANCE' && e.debut.slice(0, 4) === y);
  const projects = mockProjects().filter(p => p.dateDebut <= end && (!p.dateFin || p.dateFin >= start));
  const cadres = mockCadres().filter(c => c.statut === 'ACTIF' && c.dateRecrutement <= end);
  const conventions = CONVENTIONS.filter(c => c.dateSignature <= end && (!c.dateFin || c.dateFin >= start));
  const firstAuthor = (p: (typeof pubs)[number]) => {
    const a = p.auteurs.find(x => x.slug);
    return a ? `${a.prenom} ${a.nom}` : OWNERS.F7!.nom;
  };
  const owner = (code: SectionCode) => OWNERS[code]!.nom;

  return {
    rules: {
      chercheurs: chercheurs.map(p => ({ grade: p.grade, statut: p.statut ?? 'ACTIF' })),
      doctorants: enrolled(doctorants),
      masteriens: enrolled(masteriens),
      cadres,
      publications: pubs.map(p => ({ annee: year, type: p.type, indexee: p.classement?.systeme === 'SJR' })),
      evenements: events,
      conventions,
      projets: projects,
    },
    items: {
      F1: [['f1', 'Fiche d’identité du laboratoire', owner('F1')]],
      F2: [['f2', 'Résumé (historique, thématiques, bilan)', owner('F2')]],
      F3: chercheurs.map(p => [`c-${p.slug}`, `Enseignant-chercheur : ${short(p.prenom, p.nom)}`, `${p.prenom} ${p.nom}`, `${p.prenom} ${p.nom}`, p.axes[0]?.nom ?? null]),
      F4: enrolled(doctorants).map(d => [`d-${d.id}`, `Doctorant : ${short(d.prenom, d.nom)}`, d.directeurs[0] ? `${d.directeurs[0].prenom} ${d.directeurs[0].nom}` : owner('F4'), `${d.prenom} ${d.nom}`, d.axe?.nom ?? null]),
      F5: cadres.map(c => [`k-${c.id}`, `Cadre : ${short(c.prenom, c.nom)}`, owner('F5'), `${c.prenom} ${c.nom}`, c.axe?.nom ?? null]),
      F6: enrolled(masteriens).map(m => [`m-${m.id}`, `Mastérien : ${short(m.prenom, m.nom)}`, `${m.encadrant.prenom} ${m.encadrant.nom}`, `${m.prenom} ${m.nom}`, m.axe?.nom ?? null]),
      F7: pubs.filter(p => p.type === 'REVUE' && p.classement?.systeme === 'SJR').map(p => [`p-${p.id}`, `Article : ${p.titre}`, firstAuthor(p)]),
      F9: pubs.filter(p => p.type === 'CHAPITRE').map(p => [`p-${p.id}`, `Chapitre : ${p.titre}`, firstAuthor(p)]),
      F13: doctorants.filter(d => d.dateSoutenance?.startsWith(y)).map(d => [`t-${d.id}`, `Thèse : ${short(d.prenom, d.nom)}`, owner('F13'), `${d.prenom} ${d.nom}`, d.axe?.nom ?? null]),
      F14: masteriens.filter(m => m.dateSoutenance?.startsWith(y)).map(m => [`s-${m.id}`, `Mastère : ${short(m.prenom, m.nom)}`, owner('F14'), `${m.prenom} ${m.nom}`, m.axe?.nom ?? null]),
      F15: events.map(e => [`e-${e.id}`, `Événement : ${e.titre}`, owner('F15')]),
      F16: conventions.map((c, i) => [`v-${i}`, `Convention : ${c.nom}`, owner('F16')]),
      F17: projects.map(p => [`j-${p.id}`, `Projet : ${p.acronyme ?? p.titre}`, p.coordinateur ? `${p.coordinateur.prenom} ${p.coordinateur.nom}` : owner('F17')]),
      F18: [['b', 'Budget arrêté au 31/10', owner('F18')]],
    },
  };
}

/** Statut d'une ligne : tout est validé pour une campagne clôturée ; sinon réparti de façon stable. */
function statusFor(key: string, code: SectionCode, closed: boolean): LineStatus {
  if (closed || code === 'F1' || code === 'F3') return 'VALIDE';
  if (code === 'F18' || code === 'F2') return 'BROUILLON';
  const h = hash(key) % 100;
  return h < 64 ? 'VALIDE' : h < 80 ? 'SOUMIS' : h < 93 ? 'BROUILLON' : 'REJETE';
}

const cache = new Map<number, Line[]>();

export function lines(year: number): Line[] {
  const campaign = CAMPAIGNS.find(c => c.annee === year);
  if (!campaign) return [];
  if (cache.has(year)) return cache.get(year)!;
  const closed = campaign.statut === 'CLOTUREE';
  const open = campaign.ouverture!;
  const span = Math.max(1, Math.round((Math.min(Date.now(), Date.parse(campaign.cloture ?? todayIso())) - Date.parse(open)) / 86_400_000));
  const out: Line[] = [];
  const src = sources(year).items;
  for (const s of SECTIONS) {
    for (const [ref, element, owner, personName = null, axe = null] of src[s.code] ?? []) {
      const key = `${year}-${s.code}-${ref}`;
      const status = statusFor(key, s.code, closed);
      const createdOffset = hash(key + 'c') % Math.max(1, span - 3);
      const created = day(open, createdOffset);
      const validatedOffset = createdOffset + 2 + (hash(key + 'v') % 7);
      const validated = status === 'VALIDE' ? day(open, Math.min(validatedOffset, span)) : null;
      const submitted = status === 'BROUILLON' ? null : day(open, Math.min(createdOffset + (hash(key + 's') % 2), span));
      out.push({
        id: key, section: s.code, element, owner, status, created, validated, ref, submitted, person: personName, axe,
        motif: status === 'REJETE' ? MOTIFS[hash(key) % MOTIFS.length] : null,
        validator: status === 'VALIDE' ? 'Salma Riahi' : null,
      });
    }
  }
  cache.set(year, out);
  return out;
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

// ── Campagnes ────────────────────────────────────────────────────────
export function mockCampaigns(): ReportCampaign[] {
  return CAMPAIGNS.map(c => ({ ...c }));
}

export function mockCreateCampaign(year: number): ReportCampaign {
  const c: ReportCampaign = { annee: year, statut: 'PREPARATION', ouverture: null, finSaisie: null, arreteBudget: `${year}-10-31`, finRevue: null, cloturePrevue: null, cloture: null, verrouillee: false };
  CAMPAIGNS.push(c);
  pushAudit({ action: 'CREATION', entite: 'RAPPORT', libelle: `Campagne du rapport d’activité ${year}`, entiteId: year });
  return { ...c };
}

export function mockSetCampaignStatus(year: number, statut: CampaignStatus, motif: string | null): ReportCampaign {
  const c = CAMPAIGNS.find(x => x.annee === year)!;
  const today = todayIso();
  c.statut = statut;
  c.verrouillee = statut === 'CLOTUREE';
  if (statut === 'SAISIE' && !c.ouverture) {
    c.ouverture = today;
    c.finSaisie = day(today, 45).slice(0, 10);
  }
  if (statut === 'CLOTUREE') c.cloture = today;
  pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', libelle: `Campagne ${year} : ${statut.toLowerCase()}`, entiteId: year, motif });
  return { ...c };
}

// ── Avancement, contrôles, activité ──────────────────────────────────
export function mockProgress(year: number, me: string): ReportProgress {
  const all = lines(year);
  const neant = NEANT[year] ?? new Set<SectionCode>();
  const closed = CAMPAIGNS.find(c => c.annee === year)?.statut === 'CLOTUREE';
  return {
    annee: year,
    sections: SECTIONS.map(s => {
      const l = all.filter(x => x.section === s.code);
      const n = (st: LineStatus) => l.filter(x => x.status === st).length;
      const last = l.map(x => x.validated ?? x.created).sort().pop() ?? null;
      return {
        code: s.code, total: l.length, validees: n('VALIDE'), soumises: n('SOUMIS'), brouillons: n('BROUILLON'), rejetees: n('REJETE'),
        neant: (neant.has(s.code) || closed) && l.length === 0, responsable: ownersOf(year).get(s.code) ?? null,
        mesLignes: me ? l.filter(x => norm(x.owner) === norm(me)).length : 0, miseAJour: last,
      };
    }),
  };
}

interface CheckItem { level: 'ERREUR' | 'AVERTISSEMENT'; section: SectionCode; text: string; date: string }

function checkItems(year: number): CheckItem[] {
  const progress = mockProgress(year, '').sections;
  const now = new Date().toISOString();
  const items: CheckItem[] = [];
  for (const s of progress) {
    if (stateOf(s) === 'NON_COMMENCEE') items.push({ level: 'ERREUR', section: s.code, text: 'Rubrique vide : saisir les éléments ou la marquer « Néant »', date: now });
  }
  const budget = progress.find(s => s.code === 'F18');
  if (budget && !isDone(budget)) items.push({ level: 'ERREUR', section: 'F18', text: 'Budget non validé : la version finale ne peut pas être générée', date: now });
  const weekAgo = Date.now() - 7 * 86_400_000;
  for (const l of lines(year)) {
    if (l.status === 'SOUMIS' && Date.parse(l.created) < weekAgo) {
      items.push({ level: 'AVERTISSEMENT', section: l.section, text: `${l.element} : soumis depuis plus de 7 jours`, date: l.created });
    }
  }
  return items;
}

export function mockChecks(year: number): ReportChecks {
  const items = checkItems(year);
  return { bloquants: items.filter(i => i.level === 'ERREUR').length, avertissements: items.filter(i => i.level === 'AVERTISSEMENT').length };
}

export function mockActivity(year: number): ActivityWeek[] {
  const c = CAMPAIGNS.find(x => x.annee === year);
  if (!c?.ouverture) return [];
  const all = lines(year);
  const start = new Date(`${c.ouverture}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const until = Math.min(Date.now(), c.cloture ? Date.parse(c.cloture) : Date.now());
  const weeks: ActivityWeek[] = [];
  for (let i = 0; start.getTime() + i * 7 * 86_400_000 <= until; i++) {
    const from = start.getTime() + i * 7 * 86_400_000;
    const to = from + 7 * 86_400_000;
    const inWeek = (iso: string | null) => !!iso && Date.parse(iso) >= from && Date.parse(iso) < to;
    weeks.push({
      semaine: i + 1, debut: new Date(from).toISOString().slice(0, 10),
      saisies: all.filter(l => inWeek(l.created)).length, validations: all.filter(l => inWeek(l.validated)).length,
    });
  }
  return weeks;
}

// ── Récapitulatif ────────────────────────────────────────────────────
function validatedSources(year: number): RuleSources {
  const src = sources(year);
  const ok = new Set(lines(year).filter(l => l.status === 'VALIDE').map(l => `${l.section}:${l.ref}`));
  const keep = <T>(list: T[] | null, code: SectionCode) => {
    const refs = (src.items[code] ?? []).map(([ref]) => ok.has(`${code}:${ref}`));
    return list ? list.filter((_, i) => refs[i]) : null;
  };
  const pubs = src.rules.publications ?? [];
  const validatedPubs = mockAllPublications()
    .filter(p => p.date.slice(0, 4) === String(year))
    .map((p, i) => ({ p, rule: pubs[i] }))
    .filter(({ p }) => ok.has(`F7:p-${p.id}`) || ok.has(`F9:p-${p.id}`))
    .map(({ rule }) => rule);
  return {
    ...src.rules,
    chercheurs: keep(src.rules.chercheurs, 'F3'),
    doctorants: keep(src.rules.doctorants, 'F4'),
    cadres: keep(src.rules.cadres, 'F5'),
    masteriens: keep(src.rules.masteriens, 'F6'),
    publications: validatedPubs,
    evenements: keep(src.rules.evenements, 'F15'),
    conventions: keep(src.rules.conventions, 'F16'),
    projets: keep(src.rules.projets, 'F17'),
  };
}

export function mockSummary(year: number): ReportSummary {
  const hasPrevious = CAMPAIGNS.some(c => c.annee === year - 1);
  return {
    annee: year,
    valeurs: computeSummary(year, validatedSources(year)),
    precedent: hasPrevious ? computeSummary(year - 1, validatedSources(year - 1)) : null,
    source: 'serveur',
  };
}

// ── Tâches, rubriques « Néant », relances ────────────────────────────
export function mockTasks(year: number, me: string | null): ReportTask[] {
  const mine = (l: Line) => me === null || norm(l.owner) === norm(me);
  const tasks: ReportTask[] = [];
  for (const l of lines(year)) {
    if (l.status === 'BROUILLON' && mine(l)) tasks.push({ id: l.id, tab: 'mes-rubriques', section: l.section, element: l.element, etat: 'BROUILLON', date: l.created, motif: null, proprietaire: l.owner });
    if (l.status === 'SOUMIS' && me === null) tasks.push({ id: l.id, tab: 'a-valider', section: l.section, element: l.element, etat: 'SOUMIS', date: l.created, motif: null, proprietaire: l.owner });
    if (l.status === 'REJETE' && mine(l)) tasks.push({ id: l.id, tab: 'rejets', section: l.section, element: l.element, etat: 'REJETE', date: l.created, motif: l.motif, proprietaire: l.owner });
  }
  if (me === null) {
    checkItems(year).forEach((c, i) => tasks.push({
      id: `check-${i}`, tab: 'controles', section: c.section, element: c.text, etat: c.level === 'ERREUR' ? 'ERREUR' : 'AVERTISSEMENT', date: c.date, motif: null, proprietaire: null,
    }));
  }
  return tasks.sort((a, b) => b.date.localeCompare(a.date));
}

export function mockSetNeant(year: number, code: SectionCode, neant: boolean, motif: string | null = null): ReportProgress {
  const set = (NEANT[year] ??= new Set());
  if (neant) set.add(code); else set.delete(code);
  pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', libelle: `Rapport ${year} : rubrique ${code} ${neant ? 'marquée « Néant »' : 'rouverte'}`, entiteId: year, motif });
  return mockProgress(year, '');
}

export function mockReminders(year: number, r: ReminderRequest): { envoyes: number } {
  pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', libelle: `Rapport ${year} : relance de ${r.destinataires.length} contributeur(s)`, entiteId: year });
  return { envoyes: r.destinataires.length };
}

// ── Versions et activité ─────────────────────────────────────────────
export function mockVersions(year: number): ReportVersion[] {
  if (year === 2025) {
    return [
      { id: 3, nom: 'Rapport d’activité 2025', nature: 'FINALE', formats: ['DOCX', 'PDF', 'XLSX'], date: '2026-01-20T15:10:00Z', auteur: 'Karim Mansouri', etat: 'PRETE', telechargements: 9 },
      { id: 2, nom: 'Rapport d’activité 2025 (provisoire)', nature: 'PROVISOIRE', formats: ['PDF'], date: '2025-12-12T10:30:00Z', auteur: 'Administration', etat: 'PRETE', telechargements: 4 },
    ];
  }
  if (year === 2026) {
    return [
      { id: 5, nom: 'Rapport d’activité 2026 (provisoire)', nature: 'PROVISOIRE', formats: ['PDF', 'XLSX'], date: day(todayIso(), -3), auteur: 'Administration', etat: 'PRETE', telechargements: 2 },
      { id: 4, nom: 'Tableaux 2026 (provisoire)', nature: 'PROVISOIRE', formats: ['XLSX'], date: day(todayIso(), -12), auteur: 'Leïla Haddad', etat: 'PRETE', telechargements: 1 },
    ];
  }
  return [];
}

export function mockEvents(year: number): ReportEvent[] {
  const all = lines(year);
  const events: ReportEvent[] = [
    ...all.filter(l => l.validated).map(l => ({ id: `${l.id}-v`, type: 'VALIDATION' as const, libelle: `${l.section} · ${l.element} validé`, auteur: 'Administration', date: l.validated! })),
    ...all.map(l => ({ id: `${l.id}-c`, type: 'SAISIE' as const, libelle: `${l.section} · ${l.element} saisi`, auteur: l.owner, date: l.created })),
    ...all.filter(l => l.status === 'REJETE').map(l => ({ id: `${l.id}-r`, type: 'REJET' as const, libelle: `${l.section} · ${l.element} rejeté`, auteur: 'Administration', date: day(l.created.slice(0, 10), 2) })),
    ...mockVersions(year).map(v => ({ id: `v-${v.id}`, type: 'GENERATION' as const, libelle: `${v.nom} généré`, auteur: v.auteur, date: v.date })),
  ];
  return events.filter(e => Date.parse(e.date) <= Date.now()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
}
