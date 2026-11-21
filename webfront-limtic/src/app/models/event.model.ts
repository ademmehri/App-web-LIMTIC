/**
 * Événements scientifiques du LIMTIC (conférences, séminaires, journées, ateliers, soutenances).
 * Distincts des actualités (`News`, /api/moderateur/news), qui restent inchangées :
 * une actualité peut renvoyer vers un événement par son `slug`.
 * Les dates sont des instants ISO 8601 avec décalage (ex. 2026-10-31T09:00:00+01:00) ;
 * l'affichage se fait dans le fuseau Africa/Tunis. Le statut n'est jamais stocké : il se calcule.
 */
import { ResearchAxis } from './researcher.model';
import { AxisGalleryItem } from './axis.model';

export type EventType = 'CONFERENCE' | 'SEMINAIRE' | 'JOURNEE' | 'ATELIER' | 'SOUTENANCE';
export type EventStatus = 'A_VENIR' | 'EN_COURS' | 'PASSE';

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** GET /api/evenements — élément de la liste. */
export interface LabEventSummary {
  id: number;
  slug: string;
  titre: string;
  type: EventType;
  /** Description courte (2 lignes dans la liste). */
  resume: string;
  debut: string;
  fin: string;
  lieu: string | null;
  imageUrl: string | null;
  imageAlt: string;
  axe: ResearchAxis | null;
  /** Utilisé par le rapport d'activité. */
  organiseParLabo: boolean;
}

export interface EventSpeaker {
  prenom: string;
  nom: string;
  fonction: string | null;
  etablissement: string | null;
  photoUrl: string | null;
  /** Renseigné pour les membres du LIMTIC : lien vers la page chercheur. */
  slug: string | null;
  intervention: string | null;
}

export interface ScheduleSlot {
  /** « 09:00 » (heure locale de Tunis). */
  debut: string;
  fin: string;
  titre: string;
  description: string | null;
  intervenant: string | null;
}

export interface ScheduleDay {
  /** AAAA-MM-JJ */
  date: string;
  creneaux: ScheduleSlot[];
}

/** GET /api/evenements/{slug} */
export interface LabEvent extends LabEventSummary {
  /** HTML nettoyé côté serveur (liste blanche). */
  description: string | null;
  lienInscription: string | null;
  intervenants: EventSpeaker[];
  programme: ScheduleDay[];
  programmePdf: string | null;
  galerie: AxisGalleryItem[];
  organisateurs: string[];
  contact: { nom: string | null; email: string | null } | null;
  coordonnees: GeoPoint | null;
  /** Attendus de la refonte du back-office (voir docs/backend-todo.md). */
  publie?: boolean;
  aLaUne?: boolean;
  piecesJointes?: EventAttachment[];
}

export interface EventAttachment {
  id: number;
  nom: string;
  url: string;
  /** Octets. */
  taille: number;
}

export type EventPeriod = 'a-venir' | 'passes' | 'tous';

/** Paramètres de GET /api/evenements */
export interface EventQuery {
  statut: EventPeriod;
  type: EventType | '';
  axe: string;
  q: string;
  /** AAAA-MM-JJ */
  date: string;
  page: number;
}

export interface EventPage {
  items: LabEventSummary[];
  total: number;
  page: number;
  taille: number;
}

/** GET /api/evenements/calendrier?mois=AAAA-MM */
export interface CalendarMonth {
  mois: string;
  jours: { date: string; nombre: number }[];
}

// ── Contact ──────────────────────────────────────────────────────────

export type ContactSubject = 'these' | 'mastere' | 'stage' | 'collaboration' | 'presse' | 'donnees-personnelles' | 'autre';

/** POST /api/contact */
export interface ContactRequest {
  nom: string;
  email: string;
  telephone: string | null;
  objet: ContactSubject;
  /** Slug de l'axe concerné (cartes « Rejoindre l'axe »). */
  axe: string | null;
  message: string;
  consentement: true;
  /** Jeton du captcha, vérifié par le serveur. */
  captcha: string;
  /** Pot de miel : doit rester vide. */
  siteWeb: string;
  /** Temps passé sur le formulaire, en millisecondes. */
  dureeSaisie: number;
}

/** GET /api/parametres/contact */
/** GET /api/parametres/contact · PUT /api/admin/parametres/contact (champs facultatifs : voir docs/backend-todo.md). */
export interface ContactSettings {
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  coordonnees: GeoPoint | null;
  reseaux: {
    facebook?: string | null; linkedin?: string | null; x?: string | null; youtube?: string | null; github?: string | null;
    researchgate?: string | null; scholar?: string | null;
  };
  fax?: string | null;
  codePostal?: string | null;
  ville?: string | null;
  pays?: string | null;
  horaires?: string | null;
  /** Réseaux renseignés mais masqués sur le site. */
  reseauxMasques?: string[];
}

/** GET /api/admin/messages */
export interface ContactMessage {
  id: number;
  nom: string;
  email: string;
  telephone: string | null;
  objet: ContactSubject;
  axe: string | null;
  message: string;
  recuLe: string;
  lu: boolean;
  traite: boolean;
  /** Champs attendus de la boîte de réception (voir docs/backend-todo.md, B-3). */
  archive?: boolean;
  noteInterne?: string | null;
  noteModifieeLe?: string | null;
  noteAuteur?: string | null;
  /** Page du site d'où le formulaire a été envoyé (« /axes/vision-image »). */
  pageOrigine?: string | null;
}

/** PATCH /api/admin/messages/{id} */
export type ContactMessagePatch = Partial<Pick<ContactMessage, 'lu' | 'traite' | 'archive' | 'noteInterne'>>;

/** GET /api/admin/messages/compteurs */
export interface MessageCounters {
  nonLus: number;
  total: number;
  traites: number;
  archives: number;
}

// ── Propositions des chercheurs : GET /api/admin/evenements/propositions ──

export interface EventProposal {
  id: number;
  titre: string;
  type: EventType;
  debut: string;
  fin: string;
  lieu: string | null;
  proposePar: string;
  soumisLe: string;
}
