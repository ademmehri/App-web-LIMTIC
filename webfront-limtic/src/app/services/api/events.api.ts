/**
 * Événements (partie Brahim) : DTO de `/api/moderateur/events` et adaptateurs vers les modèles du front.
 * Le back ne gère ni axe ni programme horaire : ces champs restent vides (sections masquées), jamais inventés.
 * La couverture est une photo de la galerie de l'événement (`/api/moderateur/gallery/image/{id}`).
 */
import { environment } from '../../../environments/environment';
import {
  CalendarMonth, EventPage, EventQuery, EventSpeaker, EventType, LabEvent, LabEventSummary,
} from '../../models/event.model';
import { slugWithId, withTunisOffset } from './api-helpers';

export type BackEventType = 'CONFERENCE' | 'JOURNEE_SCIENTIFIQUE' | 'SEMINAIRE' | 'ATELIER';

export interface EventResponseDto {
  id: number; title: string; type: BackEventType;
  startDate: string; endDate: string; location: string | null; description: string | null; speakers: string | null;
  programPdfPath: string | null; programPdfName: string | null;
  imageUrl?: string | null; imageAlt?: string | null; status: 'A_VENIR' | 'EN_COURS' | 'TERMINE';
  createdAt: string | null; updatedAt: string | null;
  authorId: number | null; authorNom: string | null; authorPrenom: string | null; authorEmail: string | null;
}

/** Corps de POST/PUT /api/moderateur/events. */
export interface EventDto {
  title: string; type: BackEventType; startDate: string; endDate: string;
  location: string; description: string | null; speakers: string | null;
  /** Photo de la galerie choisie en couverture ; null la retire. */
  imageUrl: string | null; imageAlt: string | null;
}

/** Adresse du back : les photos sont servies sous /api/… (chemin relatif côté serveur). */
const ORIGIN = environment.apiUrl.replace(/\/api\/?$/, '');

/** Adresse affichable d'une image renvoyée par le back. */
export function backImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.startsWith('/') ? `${ORIGIN}${url}` : url;
}

const FROM_BACK: Record<BackEventType, EventType> = {
  CONFERENCE: 'CONFERENCE', JOURNEE_SCIENTIFIQUE: 'JOURNEE', SEMINAIRE: 'SEMINAIRE', ATELIER: 'ATELIER',
};
const TO_BACK: Partial<Record<EventType, BackEventType>> = {
  CONFERENCE: 'CONFERENCE', JOURNEE: 'JOURNEE_SCIENTIFIQUE', SEMINAIRE: 'SEMINAIRE', ATELIER: 'ATELIER',
};

/** Le type « Soutenance » du front n'existe pas côté back. */
export class UnsupportedEventTypeError extends Error {
  constructor(readonly type: EventType) {
    super(`Le type « ${type} » n'est pas encore géré par le serveur.`);
  }
}

export const PAGE_SIZE = 10;

const plain = (html: string | null) => (html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** `speakers` est un texte libre : un intervenant par ligne, virgule ou point-virgule. */
function toSpeakers(text: string | null): EventSpeaker[] {
  return (text ?? '').split(/[\n;,]+/).map(s => s.trim()).filter(Boolean).map(nom => ({
    prenom: '', nom, fonction: null, etablissement: null, photoUrl: null, slug: null, intervention: null,
  }));
}

export function eventSlug(e: Pick<EventResponseDto, 'id' | 'title'>): string {
  return slugWithId(e.title, e.id);
}

export function toEventSummary(e: EventResponseDto): LabEventSummary {
  const text = plain(e.description);
  return {
    id: e.id,
    slug: eventSlug(e),
    titre: e.title,
    type: FROM_BACK[e.type] ?? 'CONFERENCE',
    resume: text.length > 220 ? `${text.slice(0, 217).trimEnd()}…` : text,
    debut: withTunisOffset(e.startDate),
    fin: withTunisOffset(e.endDate),
    lieu: e.location,
    imageUrl: backImageUrl(e.imageUrl),
    imageAlt: e.imageAlt || e.title,
    axe: null,
    organiseParLabo: false,
  };
}

export function toLabEvent(e: EventResponseDto, apiUrl: string): LabEvent {
  return {
    ...toEventSummary(e),
    description: e.description,
    lienInscription: null,
    intervenants: toSpeakers(e.speakers),
    programme: [],
    programmePdf: e.programPdfName ? `${apiUrl}/moderateur/events/${e.id}/program` : null,
    galerie: [],
    organisateurs: [],
    contact: null,
    coordonnees: null,
    publie: true,
    aLaUne: false,
    piecesJointes: [],
  };
}

/** Heure de Tunis sans fuseau (LocalDateTime attendu par le back). */
function toLocalTunis(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`;
}

export function toEventDto(e: LabEvent): EventDto {
  const type = TO_BACK[e.type];
  if (!type) throw new UnsupportedEventTypeError(e.type);
  const speakers = e.intervenants.map(s => `${s.prenom} ${s.nom}`.trim()).filter(Boolean).join(', ');
  return {
    title: e.titre,
    type,
    startDate: toLocalTunis(e.debut),
    endDate: toLocalTunis(e.fin || e.debut),
    location: e.lieu ?? '',
    description: e.description,
    speakers: speakers || null,
    imageUrl: e.imageUrl || null,
    imageAlt: e.imageUrl ? e.imageAlt || null : null,
  };
}

/** Filtres, tri et pagination de la liste publique, appliqués dans le navigateur. */
export function filterEvents(all: LabEventSummary[], q: EventQuery, now = new Date()): EventPage {
  const t = now.getTime();
  const words = q.q.trim().toLowerCase();
  let list = all.filter(e => {
    const end = new Date(e.fin || e.debut).getTime();
    if (q.statut === 'a-venir' && end < t) return false;
    if (q.statut === 'passes' && end >= t) return false;
    if (q.type && e.type !== q.type) return false;
    if (q.axe && e.axe?.slug !== q.axe) return false;
    if (words && !`${e.titre} ${e.resume} ${e.lieu ?? ''}`.toLowerCase().includes(words)) return false;
    if (q.date && !(e.debut.slice(0, 10) <= q.date && (e.fin || e.debut).slice(0, 10) >= q.date)) return false;
    return true;
  });
  list = list.sort((a, b) => q.statut === 'passes' ? b.debut.localeCompare(a.debut) : a.debut.localeCompare(b.debut));
  const start = (q.page - 1) * PAGE_SIZE;
  return { items: list.slice(start, start + PAGE_SIZE), total: list.length, page: q.page, taille: PAGE_SIZE };
}

export function calendarOf(all: LabEventSummary[], month: string): CalendarMonth {
  const counts = new Map<string, number>();
  for (const e of all) {
    const start = new Date(e.debut.slice(0, 10));
    const end = new Date((e.fin || e.debut).slice(0, 10));
    for (let d = start; d <= end; d = new Date(d.getTime() + 86_400_000)) {
      const key = d.toISOString().slice(0, 10);
      if (key.startsWith(month)) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return { mois: month, jours: [...counts.entries()].sort().map(([date, nombre]) => ({ date, nombre })) };
}
