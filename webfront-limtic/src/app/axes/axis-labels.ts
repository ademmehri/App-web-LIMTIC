import { AxisCounts, AxisLead } from '../models/axis.model';
import { gradeLabel } from '../researchers/researcher-labels';
import { countLabel } from '../students/student-labels';

export { countLabel, gradeLabel };

export function membersOf(c: AxisCounts): number {
  return c.chercheurs + c.doctorants + c.masteriens;
}

/** « 12 membres · 48 publications » */
export function statLine(c: AxisCounts): string {
  const members = countLabel(membersOf(c), 'membre', 'membres');
  // compteur non fourni par le back : la partie « publications » est omise
  return c.publications == null ? members : `${members} · ${countLabel(c.publications, 'publication', 'publications')}`;
}

export function leadName(l: Pick<AxisLead, 'prenom' | 'nom'>): string {
  return `${l.prenom} ${l.nom}`.trim();
}

/** « Leïla Haddad », « Nadia Chaabane et Sonia Ferchichi », « A, B et C » */
export function leadsLabel(leads: AxisLead[]): string {
  const names = leads.map(leadName);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
}

/** Libellé du rôle, au singulier ou au pluriel. */
export function leadRole(leads: AxisLead[]): string {
  return leads.length > 1 ? 'Responsables' : 'Responsable';
}
