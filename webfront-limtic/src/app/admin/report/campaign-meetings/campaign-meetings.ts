import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ReportCampaignDetail } from '../../../models/report.model';
import { downloadBlob } from '../../ui/csv';
import { dateBlock, shortDay } from '../report-format';

interface Item {
  id: string;
  titre: string;
  date: string;
  debut: string | null;
  fin: string | null;
  lieu: string | null;
  kind: 'reunion' | 'echeance';
}

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const escapeIcs = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** Fichier .ics d'un rendez-vous (heure locale de Tunis ; journée entière pour une échéance). */
export function toIcs(item: Item, year: number): string {
  const day = item.date.replace(/-/g, '');
  const next = new Date(`${item.date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const when = item.debut
    ? [`DTSTART;TZID=Africa/Tunis:${day}T${item.debut.replace(':', '')}00`, `DTEND;TZID=Africa/Tunis:${day}T${(item.fin ?? item.debut).replace(':', '')}00`]
    : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, '')}`];
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LIMTIC//Rapport d’activité//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:rapport-${year}-${item.id}@limtic`, `DTSTAMP:${stamp(new Date())}`, ...when,
    `SUMMARY:${escapeIcs(`${item.titre} · rapport d’activité ${year}`)}`,
    ...(item.lieu ? [`LOCATION:${escapeIcs(item.lieu)}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

/** « Prochaines échéances et réunions » : dates de la campagne et réunions à venir, ajout à l'agenda (.ics). */
@Component({
  selector: 'app-campaign-meetings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="bo-card" aria-labelledby="meetings-title">
      <header class="bo-card__head">
        <h2 class="bo-card__title" id="meetings-title"><app-icon name="calendar" [size]="18" />Prochaines échéances et réunions</h2>
      </header>
      <div class="bo-card__body">
        @if (!items().length) {
          <p class="empty">Aucune échéance ni réunion à venir pour cette campagne.</p>
        } @else {
          <ul class="list">
            @for (m of items(); track m.id) {
              @let b = block(m.date);
              <li class="item">
                <span class="date" aria-hidden="true"><span class="date__d">{{ b.day }}</span><span class="date__m">{{ b.month }}</span></span>
                <span class="text">
                  <span class="title">{{ m.titre }}</span>
                  <span class="meta">
                    <span class="visually-hidden">{{ shortDay(m.date) }}, </span>
                    {{ m.debut ? m.debut.replace(':', ' h ') + (m.fin ? ' – ' + m.fin.replace(':', ' h ') : '') : 'Échéance' }}@if (m.lieu) { · {{ m.lieu }} }
                  </span>
                </span>
                <button type="button" class="bo-btn bo-btn--sm" (click)="download(m)" [attr.aria-label]="'Ajouter à mon agenda : ' + m.titre">
                  <app-icon name="download" [size]="14" /> .ics
                </button>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styles: `
    :host { display: block; }
    .list { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
    .item { display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 10px; border-radius: 12px; background: var(--bo-bg); }
    .date { display: grid; flex: none; place-items: center; width: 44px; height: 46px; border-radius: 10px; background: var(--bo-card); line-height: 1; }
    .date__d { font-size: 16px; font-weight: 750; font-variant-numeric: tabular-nums; }
    .date__m { margin-top: -6px; color: var(--limtic-text-muted); font-size: 10.5px; font-weight: 700; letter-spacing: 0.04em; }
    .text { display: grid; flex: 1; gap: 2px; min-width: 0; }
    .title { font-size: 13.5px; font-weight: 650; }
    .meta { overflow: hidden; color: var(--limtic-text-muted); font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; }
    .empty { margin: 0; color: var(--limtic-text-muted); font-size: 13.5px; }
  `,
})
export class CampaignMeetings {
  readonly campaign = input.required<ReportCampaignDetail>();
  readonly limit = input(4);

  protected readonly items = computed<Item[]>(() => {
    const c = this.campaign();
    const today = new Date().toISOString().slice(0, 10);
    const deadline = (id: string, titre: string, date: string | null): Item[] =>
      date ? [{ id, titre, date, debut: null, fin: null, lieu: null, kind: 'echeance' }] : [];
    const list: Item[] = [
      ...c.reunions.map(r => ({ ...r, kind: 'reunion' as const })),
      ...(c.statut === 'PREPARATION' ? deadline('ouverture', 'Ouverture de la saisie', c.ouverture) : []),
      ...(c.statut === 'PREPARATION' || c.statut === 'SAISIE' ? deadline('fin-saisie', 'Fin de la saisie', c.finSaisie) : []),
      ...(c.statut !== 'CLOTUREE' ? deadline('arrete', 'Arrêté du budget (F18)', c.arreteBudget) : []),
      ...(c.statut !== 'CLOTUREE' ? deadline('fin-revue', 'Fin de la revue', c.finRevue) : []),
      ...(c.statut !== 'CLOTUREE' ? deadline('cloture', 'Clôture prévue', c.cloturePrevue) : []),
    ];
    return list.filter(i => i.date >= today).sort((a, b) => a.date.localeCompare(b.date) || (a.debut ?? '').localeCompare(b.debut ?? '')).slice(0, this.limit());
  });

  protected download(m: Item): void {
    downloadBlob(new Blob([toIcs(m, this.campaign().annee)], { type: 'text/calendar;charset=utf-8' }), `rapport-${this.campaign().annee}-${m.id}.ics`);
  }

  protected readonly block = dateBlock;
  protected readonly shortDay = shortDay;
}
