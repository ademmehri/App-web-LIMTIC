const NUMBER = new Intl.NumberFormat('fr-FR');
const SHORT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const DAY_MONTH = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const WITH_TIME = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const parse = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);

/** Nombre au format français ; `null` → « — » (donnée indisponible, jamais 0). */
export const num = (v: number | null | undefined) => (typeof v === 'number' ? NUMBER.format(v) : '—');

/** « 3 déc. 2026 » */
export const shortDay = (iso: string | null | undefined) => (iso ? SHORT.format(parse(iso)) : '—');

/** « 3 déc. » */
export const dayMonth = (iso: string) => DAY_MONTH.format(parse(iso));

/** « 3 déc. 2026, 10:30 » */
export const dateTime = (iso: string) => WITH_TIME.format(parse(iso));

/** Bloc date : { jour: « 28 », mois: « NOV. » } */
export function dateBlock(iso: string): { day: string; month: string } {
  const d = parse(iso);
  return { day: String(d.getDate()), month: DAY_MONTH.formatToParts(d).find(p => p.type === 'month')?.value.toUpperCase() ?? '' };
}

export const plural = (n: number, one: string, many: string) => `${num(n)} ${n > 1 ? many : one}`;
