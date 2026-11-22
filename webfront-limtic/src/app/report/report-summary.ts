import { SummaryKey } from '../models/report.model';
import { SUMMARY_LINES, SummaryPart } from './report-sections.config';

type Values = Record<SummaryKey, number | null>;

/** Somme des lignes d'une partie ; `null` dès qu'une ligne est indisponible (jamais de total partiel). */
export function partTotal(values: Values | null | undefined, part: SummaryPart): number | null {
  if (!values) return null;
  const list = SUMMARY_LINES.filter(l => l.part === part).map(l => values[l.key]);
  return list.some(v => v === null) ? null : list.reduce<number>((n, v) => n + (v ?? 0), 0);
}

export interface Delta {
  value: number;
  /** « +3 », « −2 », « = ». */
  text: string;
  sign: 'up' | 'down' | 'zero';
}

export function deltaOf(cur: number | null, prev: number | null | undefined): Delta | null {
  if (cur === null || prev === null || prev === undefined) return null;
  const d = cur - prev;
  return { value: d, text: d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '=', sign: d > 0 ? 'up' : d < 0 ? 'down' : 'zero' };
}

/** Largeur d'une barre, en classe `w0` à `w100` (`report-bars.css`). */
export const widthClass = (v: number | null, max: number) => `w${v === null || max <= 0 ? 0 : Math.max(v > 0 ? 2 : 0, Math.round((v / max) * 100))}`;
