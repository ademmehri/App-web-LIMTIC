import { EventType, LabEvent } from '../../models/event.model';

/** Les dates d'événements sont saisies et enregistrées à l'heure de Tunis (UTC+1, sans heure d'été). */
const OFFSET = '+01:00';

export function toIso(date: string, time: string): string {
  return date && time ? `${date}T${time}:00${OFFSET}` : '';
}

/** « 2026-05-15T14:00:00+01:00 » → { date: « 2026-05-15 », time: « 14:00 » } (heure de Tunis). */
export function partsOf(iso: string): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  const d = new Date(new Date(iso).getTime() + 60 * 60 * 1000);
  const s = d.toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

export function addMinutes(iso: string, minutes: number): string {
  if (!iso) return '';
  const p = partsOf(new Date(new Date(iso).getTime() + minutes * 60_000).toISOString());
  return toIso(p.date, p.time);
}

export function minutesBetween(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000);
}

const frDay = (date: string) => date.split('-').reverse().join('/');
const frTime = (time: string) => time.replace(':', 'h');

/** « Cet événement aura lieu le 15/05/2026 de 14h00 à 17h45 » (ou du … au … sur plusieurs jours). */
export function eventSummary(debut: string, fin: string): string {
  if (!debut || !fin) return '';
  const a = partsOf(debut);
  const b = partsOf(fin);
  if (fin <= debut) return '';
  if (a.date === b.date) return `Cet événement aura lieu le ${frDay(a.date)} de ${frTime(a.time)} à ${frTime(b.time)}.`;
  return `Cet événement aura lieu du ${frDay(a.date)} à ${frTime(a.time)} au ${frDay(b.date)} à ${frTime(b.time)}.`;
}

/** Teinte douce de la charte par type d'événement (étiquettes du calendrier, légende). */
export const TYPE_TONE: Record<EventType, string> = {
  CONFERENCE: 'petrol',
  SEMINAIRE: 'teal',
  JOURNEE: 'green',
  ATELIER: 'amber',
  SOUTENANCE: 'gold',
};

export const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function blankEvent(date = ''): LabEvent {
  const debut = date ? toIso(date, '14:00') : '';
  return {
    id: 0, slug: '', titre: '', type: 'SEMINAIRE', resume: '', debut, fin: debut ? addMinutes(debut, 120) : '', lieu: null,
    imageUrl: null, imageAlt: '', axe: null, organiseParLabo: true, description: '', lienInscription: null, intervenants: [],
    programme: [], programmePdf: null, galerie: [], organisateurs: ['LIMTIC'], contact: null, coordonnees: null,
    publie: false, aLaUne: false, piecesJointes: [],
  };
}
