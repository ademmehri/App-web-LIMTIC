/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé seulement si `environment.useMocks` est vrai (environment.development.ts).
 * Propositions d'événements, en attendant GET|PATCH /api/admin/evenements/propositions.
 * Le journal d'audit est dans `audit.mock.ts`.
 */
import { EventProposal } from '../models/event.model';
import { pushAudit } from './audit.mock';
import { PEOPLE } from './researchers.mock';

const name = (i: number) => `${PEOPLE[i % PEOPLE.length].prenom} ${PEOPLE[i % PEOPLE.length].nom}`;

function ago(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

function ahead(days: number, hhmm: string): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.toISOString().slice(0, 10)}T${hhmm}:00+01:00`;
}

const PROPOSALS: EventProposal[] = [
  { id: 1, titre: 'Atelier : reproductibilité des expériences en apprentissage', type: 'ATELIER', debut: ahead(12, '09:30'), fin: ahead(12, '12:30'), lieu: 'Salle de réunion LIMTIC', proposePar: name(1), soumisLe: ago(18) },
  { id: 2, titre: 'Séminaire doctoral de printemps', type: 'SEMINAIRE', debut: ahead(25, '14:00'), fin: ahead(25, '17:00'), lieu: null, proposePar: name(4), soumisLe: ago(40) },
];

export function mockProposals(): EventProposal[] {
  return [...PROPOSALS];
}

export function mockDecideProposal(id: number, accept: boolean): void {
  const i = PROPOSALS.findIndex(p => p.id === id);
  if (i < 0) return;
  const [p] = PROPOSALS.splice(i, 1);
  pushAudit({ action: accept ? 'VALIDATION' : 'REJET', entite: 'EVENEMENT', libelle: p.titre, entiteId: p.id });
}

export function mockRestoreProposal(p: EventProposal): void {
  if (!PROPOSALS.some(x => x.id === p.id)) PROPOSALS.unshift(p);
}
