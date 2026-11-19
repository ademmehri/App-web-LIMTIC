import { EventStatus, EventType, LabEventSummary } from '../models/event.model';

/** Les événements du laboratoire sont toujours affichés à l'heure de Tunis. */
export const TZ = 'Africa/Tunis';

export const TYPE_LABEL: Record<EventType, string> = {
  CONFERENCE: 'Conférence',
  SEMINAIRE: 'Séminaire',
  JOURNEE: 'Journée scientifique',
  ATELIER: 'Atelier',
  SOUTENANCE: 'Soutenance de thèse',
};

export const STATUS_LABEL: Record<EventStatus, string> = {
  A_VENIR: 'À venir',
  EN_COURS: 'En cours',
  PASSE: 'Passé',
};

const KEY = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const TIME = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const LONG_DAY = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const SHORT_DAY = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
const DAY_MONTH = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const MONTH_YEAR = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', month: 'long', year: 'numeric' });

/** « 2026-10-31 » : jour civil à Tunis. */
export function dayKey(iso: string | Date): string {
  return KEY.format(typeof iso === 'string' ? new Date(iso) : iso);
}

/** Date UTC à midi pour un jour civil (évite tout décalage d'affichage). */
export function keyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function addDays(key: string, n: number): string {
  const d = keyToDate(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « 1 déc. » → « 1er déc. », « mardi 1 décembre » → « mardi 1er décembre ». */
const premier = (s: string) => s.replace(/(^|\s)1(\s)/, (_m, a: string, b: string) => `${a}1er${b}`);

/** « mercredi 31 octobre 2026 » */
export function longDay(key: string): string {
  return premier(LONG_DAY.format(keyToDate(key)));
}

/** « Mercredi 31 oct. 2026 » */
export function shortDay(key: string): string {
  return capitalize(premier(SHORT_DAY.format(keyToDate(key))));
}

/** « 31 oct. » */
export function dayMonth(key: string): string {
  return premier(DAY_MONTH.format(keyToDate(key)));
}

/** « Novembre 2026 » à partir de « 2026-11 » */
export function monthLabel(month: string): string {
  return capitalize(MONTH_YEAR.format(keyToDate(`${month}-01`)));
}

/** « 09h00 » */
export function time(iso: string): string {
  return TIME.format(new Date(iso)).replace(':', 'h');
}

/** « 09:00 » → « 09h00 » (créneaux du programme). */
export function slotTime(hhmm: string): string {
  return hhmm.replace(':', 'h');
}

/** Statut calculé à partir des dates. */
export function statusOf(e: Pick<LabEventSummary, 'debut' | 'fin'>, now: Date): EventStatus {
  const t = now.getTime();
  if (t < new Date(e.debut).getTime()) return 'A_VENIR';
  return t <= new Date(e.fin).getTime() ? 'EN_COURS' : 'PASSE';
}

export function isMultiDay(e: Pick<LabEventSummary, 'debut' | 'fin'>): boolean {
  return dayKey(e.debut) !== dayKey(e.fin);
}

/** « Mercredi 31 oct. 2026 » ou « Du 12 au 14 nov. 2026 » */
export function dateRange(e: Pick<LabEventSummary, 'debut' | 'fin'>): string {
  const a = dayKey(e.debut);
  const b = dayKey(e.fin);
  if (a === b) return shortDay(a);
  const sameMonth = a.slice(0, 7) === b.slice(0, 7);
  return sameMonth
    ? `Du ${Number(a.slice(8)) === 1 ? '1er' : Number(a.slice(8))} au ${dayMonth(b)} ${b.slice(0, 4)}`
    : `Du ${dayMonth(a)} au ${dayMonth(b)} ${b.slice(0, 4)}`;
}

/** « 09h00 – 17h00 » */
export function hours(e: Pick<LabEventSummary, 'debut' | 'fin'>): string {
  return `${time(e.debut)} – ${time(e.fin)}`;
}

/** Bloc date « 31 / OCT. » */
export function dateBlock(iso: string): { day: string; month: string } {
  const key = dayKey(iso);
  return { day: String(Number(key.slice(8))), month: DAY_MONTH.format(keyToDate(key)).split(' ')[1].toUpperCase() };
}

/** « Aujourd’hui », « Demain », « Dans 12 jours » (jours civils à Tunis). */
export function countdown(debut: string, now: Date): string {
  const days = Math.round((keyToDate(dayKey(debut)).getTime() - keyToDate(dayKey(now)).getTime()) / 86_400_000);
  if (days <= 0) return 'Aujourd’hui';
  if (days === 1) return 'Demain';
  return `Dans ${days} jours`;
}

/** Instant correspondant à une heure locale de Tunis (UTC+1, sans heure d'été). */
export function tunisInstant(key: string, hhmm: string): Date {
  return new Date(`${key}T${hhmm}:00+01:00`);
}
