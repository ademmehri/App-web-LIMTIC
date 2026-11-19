import { ParamMap, Params } from '@angular/router';
import { EventPeriod, EventQuery, EventType } from '../models/event.model';
import { TYPE_LABEL } from './event-dates';

export const EVENT_TYPES = Object.keys(TYPE_LABEL) as EventType[];

export const PERIODS: { value: EventPeriod; label: string }[] = [
  { value: 'a-venir', label: 'À venir' },
  { value: 'passes', label: 'Passés' },
  { value: 'tous', label: 'Tous' },
];

/** Filtres de /evenements, portés par l'URL (?statut=&type=&axe=&q=&date=). */
export type EventFilters = Omit<EventQuery, 'page'>;

export const DEFAULT_FILTERS: EventFilters = { statut: 'a-venir', type: '', axe: '', q: '', date: '' };

export function parseEventFilters(p: ParamMap): EventFilters {
  const statut = p.get('statut');
  const type = p.get('type') ?? '';
  const date = p.get('date') ?? '';
  return {
    statut: PERIODS.some(x => x.value === statut) ? (statut as EventPeriod) : 'a-venir',
    type: EVENT_TYPES.includes(type as EventType) ? (type as EventType) : '',
    axe: p.get('axe') ?? '',
    q: (p.get('q') ?? '').slice(0, 100),
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
  };
}

export function toEventParams(f: EventFilters): Params {
  return {
    statut: f.statut === 'a-venir' ? null : f.statut,
    type: f.type || null,
    axe: f.axe || null,
    q: f.q.trim() || null,
    date: f.date || null,
  };
}
