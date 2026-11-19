const DAY = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** « 12/10/2022 » (ou chaîne vide si la date est absente ou invalide). */
export function frDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? '' : DAY.format(d);
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

export const fullName = (p: { prenom?: string | null; nom?: string | null }) => `${p.prenom ?? ''} ${p.nom ?? ''}`.trim();
