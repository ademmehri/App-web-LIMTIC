/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé seulement si `environment.useMocks` est vrai (environment.development.ts).
 * Journal d'audit et propositions d'événements, en attendant les endpoints :
 * GET /api/admin/audit, GET|PATCH /api/admin/evenements/propositions.
 */
import { AuditEntry, AuditPage } from '../models/audit.model';
import { EventProposal } from '../models/event.model';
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

const AUDIT: AuditEntry[] = [
  { id: 12, action: 'VALIDATION', entite: 'PUBLICATION', libelle: 'Explainable graph neural networks for clinical triage', auteur: 'Administration', date: ago(2) },
  { id: 11, action: 'CREATION', entite: 'EVENEMENT', libelle: 'Séminaire : apprentissage fédéré et confidentialité', auteur: name(0), date: ago(5) },
  { id: 10, action: 'MODIFICATION', entite: 'DOCTORANT', libelle: 'Fiche de thèse mise à jour', auteur: name(2), date: ago(20) },
  { id: 9, action: 'REJET', entite: 'PUBLICATION', libelle: 'Étude préliminaire sur la segmentation d’images satellites', auteur: 'Administration', date: ago(26) },
  { id: 8, action: 'CREATION', entite: 'COMPTE', libelle: 'Nouveau compte chercheur', auteur: 'Administration', date: ago(30) },
  { id: 7, action: 'MODIFICATION', entite: 'AXE', libelle: 'Axe Données et systèmes intelligents', auteur: name(1), date: ago(50) },
  { id: 6, action: 'SUPPRESSION', entite: 'ACTUALITE', libelle: 'Annonce obsolète retirée', auteur: 'Administration', date: ago(75) },
  { id: 5, action: 'CREATION', entite: 'PUBLICATION', libelle: 'Federated learning under heterogeneous data', auteur: name(3), date: ago(96) },
];

const PROPOSALS: EventProposal[] = [
  { id: 1, titre: 'Atelier : reproductibilité des expériences en apprentissage', type: 'ATELIER', debut: ahead(12, '09:30'), fin: ahead(12, '12:30'), lieu: 'Salle de réunion LIMTIC', proposePar: name(1), soumisLe: ago(18) },
  { id: 2, titre: 'Séminaire doctoral de printemps', type: 'SEMINAIRE', debut: ahead(25, '14:00'), fin: ahead(25, '17:00'), lieu: null, proposePar: name(4), soumisLe: ago(40) },
];

export function mockAuditRecent(limit: number): AuditEntry[] {
  return AUDIT.slice(0, limit);
}

export function mockAuditPage(page: number, taille: number): AuditPage {
  return { items: AUDIT.slice(page * taille, (page + 1) * taille), total: AUDIT.length, page, taille };
}

export function mockProposals(): EventProposal[] {
  return [...PROPOSALS];
}

export function mockDecideProposal(id: number, accept: boolean): void {
  const i = PROPOSALS.findIndex(p => p.id === id);
  if (i < 0) return;
  const [p] = PROPOSALS.splice(i, 1);
  AUDIT.unshift({ id: Date.now(), action: accept ? 'VALIDATION' : 'REJET', entite: 'EVENEMENT', libelle: p.titre, auteur: 'Administration', date: new Date().toISOString() });
}

export function mockRestoreProposal(p: EventProposal): void {
  if (!PROPOSALS.some(x => x.id === p.id)) PROPOSALS.unshift(p);
}
