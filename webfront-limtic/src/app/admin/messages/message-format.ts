import { SUBJECTS } from '../../contact/contact-form/contact-form';
import { ContactMessage, ContactSubject } from '../../models/event.model';

const TZ = 'Africa/Tunis';
const TIME = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: 'numeric', month: 'short' });
const DAY_YEAR = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
const FULL = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
const KEY = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const RELATIVE = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

const hhmm = (d: Date) => TIME.format(d).replace(':', 'h');

export function subjectLabel(s: ContactSubject): string {
  return SUBJECTS.find(x => x.value === s)?.label ?? s;
}

const GREETING = /^\s*(bonjour|bonsoir|salut|madame,?\s*monsieur|madame|monsieur|cher[e]?s?|chère)[^\n,]*[,\n]\s*/i;

/** Message sans formule d'appel, espaces normalisés. */
function body(m: ContactMessage): string {
  return m.message.replace(GREETING, '').trim();
}

/** Ligne d'objet : première phrase du message (le formulaire n'a pas de champ « objet » libre). */
export function messageTitle(m: ContactMessage, max = 90): string {
  const raw = body(m).split(/(?<=[.!?])\s+|\n/)[0]?.trim() || subjectLabel(m.objet);
  const first = raw.charAt(0).toUpperCase() + raw.slice(1);
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}

export function messagePreview(m: ContactMessage): string {
  return body(m).replace(/\s+/g, ' ');
}

/** « 10h32 » aujourd'hui, « Hier », « 9 juil. », « 9 juil. 2025 ». */
export function shortDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = KEY.format(d);
  if (day === KEY.format(now)) return hhmm(d);
  if (day === KEY.format(new Date(now.getTime() - 86_400_000))) return 'Hier';
  return (d.getFullYear() === now.getFullYear() ? DAY : DAY_YEAR).format(d);
}

/** « 20/11/2026 à 10h32 (il y a 15 min) » */
export function fullDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  return `${FULL.format(d)} à ${hhmm(d)} (${relative(d, now)})`;
}

function relative(d: Date, now: Date): string {
  const min = Math.round((now.getTime() - d.getTime()) / 60_000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const days = Math.round(h / 24);
  if (days < 30) return RELATIVE.format(-days, 'day');
  const months = Math.round(days / 30);
  return months < 12 ? RELATIVE.format(-months, 'month') : RELATIVE.format(-Math.round(months / 12), 'year');
}

export function dayOf(iso: string): string {
  return KEY.format(new Date(iso));
}
