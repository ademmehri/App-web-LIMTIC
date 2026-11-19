import { LabEventSummary } from '../models/event.model';

/** Échappement RFC 5545 des valeurs texte. */
function text(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Instant au format UTC « 20261031T080000Z ». */
function stamp(iso: string | Date): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Coupe les lignes à 75 octets environ (continuation par une espace). */
function fold(line: string): string {
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 72) parts.push((i ? ' ' : '') + line.slice(i, i + 72));
  return parts.join('\r\n');
}

/** Fichier iCalendar pour un ou plusieurs événements. */
export function toIcs(events: LabEventSummary[], origin: string, name = 'Agenda du LIMTIC'): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LIMTIC//Agenda//FR', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${text(name)}`];
  const now = stamp(new Date());
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:evenement-${e.id}@limtic`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(e.debut)}`,
      `DTEND:${stamp(e.fin)}`,
      `SUMMARY:${text(e.titre)}`,
      `DESCRIPTION:${text(e.resume)}`,
      ...(e.lieu ? [`LOCATION:${text(e.lieu)}`] : []),
      `URL:${origin}/evenements/${e.slug}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
