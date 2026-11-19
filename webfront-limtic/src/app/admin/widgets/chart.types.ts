/** Teinte catégorielle, en ordre fixe : 1 vert, 2 pétrole, 3 teal, 4 ambre, `other` gris. */
export type ChartTone = '1' | '2' | '3' | '4' | 'other';

export interface ChartSeries {
  key: string;
  label: string;
  tone: ChartTone;
}

export interface ChartBucket {
  /** Libellé court de l'axe (« 2024 », « mars »). */
  label: string;
  /** Libellé complet de l'infobulle (« Mars 2025 »). */
  longLabel: string;
  values: Record<string, number>;
}

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  tone: ChartTone;
}

const TONES: ChartTone[] = ['1', '2', '3', '4'];

/** Attribue les teintes dans l'ordre ; au-delà de quatre, regroupe dans « Autres ». */
export function toSlices(entries: { key: string; label: string; value: number }[]): DonutSlice[] {
  const sorted = [...entries].filter(e => e.value > 0).sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, sorted.length > 4 ? 3 : 4).map((e, i) => ({ ...e, tone: TONES[i] }));
  const rest = sorted.slice(head.length);
  if (rest.length === 0) return head;
  return [...head, { key: 'autres', label: `Autres (${rest.length})`, value: rest.reduce((s, e) => s + e.value, 0), tone: 'other' }];
}
