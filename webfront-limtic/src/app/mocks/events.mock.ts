/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé seulement si `environment.useMocks` est vrai (environment.development.ts).
 * Événements, intervenants externes et messages sont inventés ; les dates sont
 * placées autour de la date du jour pour couvrir les statuts à venir, en cours et passé.
 * Aucune photo de personne : seules les photos libres de droits du hero (déjà dans le projet)
 * servent à tester la galerie.
 */
import {
  CalendarMonth, ContactMessage, ContactRequest, ContactSettings, EventPage, EventQuery, EventType, LabEvent,
  LabEventSummary,
} from '../models/event.model';
import { AXES, PEOPLE } from './researchers.mock';
import { dayKey, statusOf } from '../events/event-dates';

const today = dayKey(new Date());
function shift(days: number, hhmm: string): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.toISOString().slice(0, 10)}T${hhmm}:00+01:00`;
}

interface Seed {
  titre: string; type: EventType; start: [number, string]; end: [number, string]; lieu: string | null;
  axe: keyof typeof AXES | null; resume: string; labo?: boolean; inscription?: boolean; programme?: boolean;
  intervenants?: (string | [string, string, string, string])[]; galerie?: boolean;
}

const ISI = 'Amphithéâtre A, ISI Ariana';
const SEEDS: Seed[] = [
  { titre: 'Journée scientifique du LIMTIC 2026', type: 'JOURNEE', start: [12, '09:00'], end: [13, '17:00'], lieu: ISI, axe: null,
    resume: 'Deux journées de présentations des travaux des axes, sessions posters des doctorants et table ronde avec les partenaires.',
    labo: true, inscription: true, programme: true,
    intervenants: ['leila-haddad', 'nadia-chaabane', ['Claire', 'Morel', 'Professeure', 'Université partenaire (fictive)']] },
  { titre: 'Séminaire : explicabilité des modèles de risque clinique', type: 'SEMINAIRE', start: [5, '14:00'], end: [5, '16:00'],
    lieu: 'Salle de conférences, ISI Ariana', axe: 'ia', resume: 'Présentation des travaux récents de l’axe et discussion ouverte avec les doctorants.',
    labo: true, intervenants: ['amira-gharbi'] },
  { titre: 'Atelier pratique : graphes de connaissances', type: 'ATELIER', start: [21, '09:30'], end: [21, '12:30'],
    lieu: 'Salle TP 3, ISI Ariana', axe: 'kg', resume: 'Atelier d’initiation à la construction et à l’interrogation de graphes de connaissances.',
    labo: true, inscription: true, intervenants: ['olfa-mejri'] },
  { titre: 'Soutenance de thèse — vision embarquée', type: 'SOUTENANCE', start: [28, '10:00'], end: [28, '13:00'],
    lieu: ISI, axe: 'img', resume: 'Soutenance publique d’une thèse de doctorat en informatique. Entrée libre dans la limite des places disponibles.',
    labo: true },
  { titre: 'Conférence invitée : données de recherche ouvertes', type: 'CONFERENCE', start: [0, '08:00'], end: [0, '23:00'],
    lieu: ISI, axe: 'data', resume: 'Conférence sur la gouvernance des données de recherche et les principes FAIR.', labo: false,
    programme: true, intervenants: [['Marc', 'Dupont', 'Chercheur', 'Organisme de recherche (fictif)']] },
  { titre: 'Séminaire des doctorants', type: 'SEMINAIRE', start: [-9, '14:00'], end: [-9, '17:00'],
    lieu: 'Salle de conférences, ISI Ariana', axe: null, resume: 'Les doctorants de première année présentent leur sujet et leur plan de travail.',
    labo: true, galerie: true },
  { titre: 'Journée « IA et santé »', type: 'JOURNEE', start: [-34, '09:00'], end: [-34, '17:00'], lieu: ISI, axe: 'ia',
    resume: 'Rencontre entre chercheurs et praticiens autour des usages de l’apprentissage automatique en santé.',
    labo: true, programme: true, galerie: true, intervenants: ['leila-haddad', 'hichem-trabelsi'] },
  { titre: 'Atelier : modélisation des processus métier', type: 'ATELIER', start: [-61, '09:00'], end: [-61, '12:00'],
    lieu: 'Salle TP 1, ISI Ariana', axe: 'si', resume: 'Atelier pratique de modélisation BPMN appliquée aux systèmes d’information.', labo: true },
  { titre: 'Conférence : vision par ordinateur et agriculture', type: 'CONFERENCE', start: [-95, '10:00'], end: [-95, '12:00'],
    lieu: null, axe: 'img', resume: 'Conférence en ligne sur les usages de la vision embarquée en agriculture de précision.', labo: false },
];

const BY_SLUG = new Map(PEOPLE.map(p => [p.slug, p]));
const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const GALLERY = [
  ['assets/images/hero/hero-1-reseau-1920.webp', 'Baie de serveurs dans la pénombre', 'Démonstration sur la plateforme de calcul'],
  ['assets/images/hero/hero-4-donnees-1920.webp', 'Poste de travail éclairé dans une salle sombre', 'Séance de travaux pratiques'],
  ['assets/images/hero/hero-3-ia-1920.webp', 'Traits de lumière verte sur fond noir', 'Visualisation présentée en séance'],
  ['assets/images/hero/hero-2-binaire-1920.webp', 'Colonnes de code vert sur fond noir', 'Écran de démonstration'],
];

function build(s: Seed, i: number): LabEvent {
  const debut = shift(...s.start);
  const fin = shift(...s.end);
  const days = s.end[0] - s.start[0] + 1;
  return {
    id: i + 1, slug: slugify(s.titre), titre: s.titre, type: s.type, resume: s.resume, debut, fin, lieu: s.lieu,
    imageUrl: null, imageAlt: '', axe: s.axe ? AXES[s.axe] : null, organiseParLabo: s.labo ?? false,
    description: `<p>${s.resume}</p><p>Texte fictif de présentation, à remplacer par celui de l’administration.</p>`,
    lienInscription: s.inscription ? 'https://example.org/inscription-fictive' : null,
    intervenants: (s.intervenants ?? []).map(x => {
      if (Array.isArray(x)) return { prenom: x[0], nom: x[1], fonction: x[2], etablissement: x[3], photoUrl: null, slug: null, intervention: 'Conférence invitée' };
      const p = BY_SLUG.get(x)!;
      return { prenom: p.prenom, nom: p.nom, fonction: null, etablissement: 'ISI, Université de Tunis El Manar', photoUrl: null, slug: x,
        intervention: 'Présentation des travaux de l’axe' };
    }),
    programme: s.programme ? Array.from({ length: days }, (_, d) => ({
      date: dayKey(shift(s.start[0] + d, '12:00')),
      creneaux: [
        { debut: '08:00', fin: '09:00', titre: 'Accueil des participants', description: 'Retrait des badges et café d’accueil.', intervenant: null },
        { debut: '09:00', fin: '10:30', titre: d === 0 ? 'Ouverture et présentation des axes' : 'Session posters des doctorants', description: null, intervenant: d === 0 ? 'Direction du laboratoire' : null },
        { debut: '10:30', fin: '12:00', titre: 'Conférence invitée', description: 'Intervention suivie d’un temps de questions.', intervenant: null },
        { debut: '14:00', fin: '16:00', titre: 'Table ronde', description: null, intervenant: null },
        { debut: '16:00', fin: '23:00', titre: 'Clôture', description: null, intervenant: null },
      ],
    })) : [],
    programmePdf: s.programme ? 'https://example.org/programme-fictif.pdf' : null,
    galerie: s.galerie ? GALLERY.map(([url, alt, titre], g) => ({ id: g + 1, url, alt, titre, annee: Number(debut.slice(0, 4)), legende: 'Légende fictive.', ordre: g + 1 })) : [],
    organisateurs: s.labo ? ['LIMTIC'] : ['LIMTIC', 'Partenaire (fictif)'],
    contact: { nom: 'Secrétariat du laboratoire', email: null },
    coordonnees: null,
  };
}

const EVENTS: LabEvent[] = SEEDS.map(build);
const summary = ({ id, slug, titre, type, resume, debut, fin, lieu, imageUrl, imageAlt, axe, organiseParLabo }: LabEvent): LabEventSummary =>
  ({ id, slug, titre, type, resume, debut, fin, lieu, imageUrl, imageAlt, axe, organiseParLabo });
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export const PAGE_SIZE = 10;

export function mockEvents(q: EventQuery): EventPage {
  const now = new Date();
  const words = norm(q.q.trim()).split(/\s+/).filter(Boolean);
  let list = EVENTS.filter(e => {
    if (q.date) { if (!(dayKey(e.debut) <= q.date && q.date <= dayKey(e.fin))) return false; }
    else if (q.statut === 'a-venir' && statusOf(e, now) === 'PASSE') return false;
    else if (q.statut === 'passes' && statusOf(e, now) !== 'PASSE') return false;
    if (q.type && e.type !== q.type) return false;
    if (q.axe && e.axe?.slug !== q.axe) return false;
    const hay = norm(`${e.titre} ${e.resume} ${e.lieu ?? ''}`);
    return words.every(w => hay.includes(w));
  });
  list = list.sort((a, b) => (q.statut === 'a-venir' || q.date ? 1 : -1) * a.debut.localeCompare(b.debut));
  const start = (q.page - 1) * PAGE_SIZE;
  return { items: list.slice(start, start + PAGE_SIZE).map(summary), total: list.length, page: q.page, taille: PAGE_SIZE };
}

export function mockCalendar(month: string): CalendarMonth {
  const counts = new Map<string, number>();
  for (const e of EVENTS) {
    for (let k = dayKey(e.debut); k <= dayKey(e.fin); k = dayKey(new Date(new Date(`${k}T12:00:00Z`).getTime() + 86_400_000))) {
      if (k.startsWith(month)) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return { mois: month, jours: [...counts.entries()].sort().map(([date, nombre]) => ({ date, nombre })) };
}

export function mockEvent(slug: string): LabEvent {
  const e = EVENTS.find(x => x.slug === slug);
  if (!e) throw new Error('404');
  return e;
}

export function mockRelated(slug: string): LabEventSummary[] {
  const e = mockEvent(slug);
  return EVENTS.filter(x => x.slug !== slug && ((e.axe && x.axe?.slug === e.axe.slug) || x.type === e.type))
    .concat(EVENTS.filter(x => x.slug !== slug))
    .filter((x, i, all) => all.indexOf(x) === i).slice(0, 3).map(summary);
}

/** Accueil : les prochains événements, complétés par les plus récents passés. */
export function mockFeatured(): LabEventSummary[] {
  const now = new Date();
  const upcoming = EVENTS.filter(e => statusOf(e, now) !== 'PASSE').sort((a, b) => a.debut.localeCompare(b.debut));
  const past = EVENTS.filter(e => statusOf(e, now) === 'PASSE').sort((a, b) => b.debut.localeCompare(a.debut));
  return [...upcoming, ...past].slice(0, 4).map(summary);
}

export function mockAdminEvents(): LabEvent[] {
  return EVENTS;
}

export function mockSaveEvent(e: LabEvent): LabEvent {
  const i = EVENTS.findIndex(x => x.id === e.id);
  if (i >= 0) EVENTS[i] = e;
  else EVENTS.unshift({ ...e, id: Math.max(...EVENTS.map(x => x.id)) + 1 });
  return i >= 0 ? EVENTS[i] : EVENTS[0];
}

// ── Contact ──────────────────────────────────────────────────────────

/**
 * Adresse publique de l'ISI (à confirmer par l'équipe). E-mail fictif (domaine .exemple),
 * téléphone et coordonnées GPS non renseignés : ils doivent venir des paramètres généraux.
 */
const SETTINGS: ContactSettings = {
  email: 'secretariat@limtic.exemple',
  telephone: null,
  adresse: 'Institut Supérieur d’Informatique, 2 rue Abou Raihane Bayrouni, 2080 Ariana, Tunisie',
  coordonnees: null,
  reseaux: { linkedin: 'https://www.linkedin.com/' },
};

export function mockSettings(): ContactSettings {
  return SETTINGS;
}

export function mockSaveSettings(s: ContactSettings): ContactSettings {
  Object.assign(SETTINGS, s);
  return SETTINGS;
}

const MESSAGES: ContactMessage[] = [
  { id: 1, nom: 'Candidat fictif', email: 'candidat@exemple.org', telephone: null, objet: 'these', axe: 'intelligence-artificielle',
    message: 'Message fictif : je souhaite candidater pour une thèse dans l’axe Intelligence artificielle.', recuLe: shift(-1, '10:12'), lu: false, traite: false },
  { id: 2, nom: 'Partenaire fictif', email: 'partenaire@exemple.org', telephone: '+216 00 000 000', objet: 'collaboration', axe: null,
    message: 'Message fictif : proposition de collaboration scientifique sur un projet commun.', recuLe: shift(-4, '16:40'), lu: true, traite: false },
  { id: 3, nom: 'Journaliste fictif', email: 'presse@exemple.org', telephone: null, objet: 'presse', axe: null,
    message: 'Message fictif : demande d’entretien au sujet de la journée scientifique.', recuLe: shift(-12, '09:05'), lu: true, traite: true },
];

export function mockMessages(): ContactMessage[] {
  return MESSAGES;
}

export function mockUpdateMessage(id: number, patch: Partial<Pick<ContactMessage, 'lu' | 'traite'>>): ContactMessage {
  const m = MESSAGES.find(x => x.id === id);
  if (!m) throw new Error('404');
  return Object.assign(m, patch);
}

export function mockSendContact(req: ContactRequest): { ok: true } {
  MESSAGES.unshift({
    id: MESSAGES.length + 1, nom: req.nom, email: req.email, telephone: req.telephone, objet: req.objet, axe: req.axe,
    message: req.message, recuLe: new Date().toISOString(), lu: false, traite: false,
  });
  return { ok: true };
}

export function mockDeleteEvent(id: number): void {
  const i = EVENTS.findIndex(e => e.id === id);
  if (i >= 0) EVENTS.splice(i, 1);
}
