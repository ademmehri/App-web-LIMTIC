/**
 * JEU DE DONNÉES FICTIF — développement uniquement (`environment.useMocks`).
 * Écran « Campagne » du rapport : détail et paramètres de la campagne, passages d'étape, lignes F1 à F18
 * et leur cycle (brouillon, soumis, validé, verrouillé), points d'attention et tâches. Les lignes sont celles
 * de `report.mock.ts` ; conditions, points d'attention et tâches sont calculés avec `campaign-rules.ts`.
 * Seuls l'historique des étapes et les deux réunions sont saisis à la main.
 */
import {
  CampaignMeeting, CampaignMilestone, RecordAttachment, CampaignSettings, CampaignStatus, CampaignTask, CarryOverPreview, RecordState,
  ReportCampaignDetail, ReportRecord, AttentionPoint, TransitionCheck, RecordPage,
} from '../models/report.model';
import { Doctorant, Masterien } from '../models/student.model';
import { CampaignRights, attentionPoints, campaignTasks, transitionChecks } from '../report/campaign-rules';
import { SECTIONS } from '../report/report-sections';
import { CAMPAIGNS, NEANT, lines, mockChecks, mockProgress, mockSetCampaignStatus, ownersOf } from './report.mock';
import { PEOPLE, mockAllPublications } from './researchers.mock';
import { mockAdminList as mockStudents } from './students.mock';
import { mockCadres } from './cadres.mock';
import { pushAudit } from './audit.mock';

const DIRECTEUR = `${PEOPLE[0].prenom} ${PEOPLE[0].nom}`;
const ADMINISTRATION = 'Salma Riahi';

interface Extra {
  historique: CampaignMilestone[];
  reunions: CampaignMeeting[];
  relances: CampaignSettings['relances'];
  reprise: string | null;
  versionFinale: ReportCampaignDetail['versionFinale'];
}

const step = (etape: CampaignStatus, date: string, auteur: string): CampaignMilestone => ({ etape, date, auteur, motif: null, force: false, compteRendu: null });

const EXTRA = new Map<number, Extra>([
  [2025, {
    historique: [
      step('PREPARATION', '2025-09-15T09:00:00Z', ADMINISTRATION), step('SAISIE', '2025-10-06T08:30:00Z', DIRECTEUR),
      step('REVUE', '2025-12-05T17:00:00Z', DIRECTEUR), step('CLOTUREE', '2026-01-20T15:00:00Z', DIRECTEUR),
    ],
    reunions: [],
    relances: { actives: true, joursAvant: [7, 2] },
    reprise: null,
    versionFinale: { id: 3, date: '2026-01-20T15:10:00Z' },
  }],
  [2026, {
    historique: [step('PREPARATION', '2026-09-14T09:00:00Z', ADMINISTRATION), step('SAISIE', '2026-10-05T08:30:00Z', DIRECTEUR)],
    reunions: [
      { id: 'lancement', titre: 'Réunion de lancement', date: '2026-10-02', debut: '09:30', fin: '11:00', lieu: 'Salle du conseil' },
      { id: 'revue', titre: 'Revue avec la direction', date: '2026-12-10', debut: '10:00', fin: '12:00', lieu: 'Salle du conseil' },
    ],
    relances: { actives: true, joursAvant: [7, 2] },
    reprise: '2026-09-16T10:00:00Z',
    versionFinale: null,
  }],
]);

const extraOf = (year: number): Extra => {
  if (!EXTRA.has(year)) EXTRA.set(year, { historique: [], reunions: [], relances: { actives: false, joursAvant: [7, 2] }, reprise: null, versionFinale: null });
  return EXTRA.get(year)!;
};

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function campaignOf(year: number) {
  const c = CAMPAIGNS.find(x => x.annee === year);
  if (!c) throw new Error('404');
  return c;
}

export function mockCampaignDetail(year: number): ReportCampaignDetail {
  const c = campaignOf(year);
  const x = extraOf(year);
  const neant = NEANT[year] ?? new Set();
  const owners = ownersOf(year);
  return {
    ...c,
    parametres: {
      ouverture: c.ouverture, finSaisie: c.finSaisie, finRevue: c.finRevue, cloturePrevue: c.cloturePrevue, arreteBudget: c.arreteBudget,
      rubriques: SECTIONS.map(s => ({ code: s.code, responsable: owners.get(s.code) ?? null, neant: neant.has(s.code) })),
      relances: { ...x.relances, joursAvant: [...x.relances.joursAvant] },
    },
    historique: x.historique.map(h => ({ ...h })),
    reunions: x.reunions.map(r => ({ ...r })),
    relancesDisponibles: true,
    versionFinale: x.versionFinale,
  };
}

export function mockTransitionChecks(year: number): TransitionCheck[] {
  return transitionChecks({ campaign: mockCampaignDetail(year), sections: mockProgress(year, '').sections, checks: mockChecks(year) });
}

/** Passage d'étape (ou réouverture) : refusé si les conditions ne sont pas remplies sans passage forcé autorisé. */
export function mockSetStatus(year: number, statut: CampaignStatus, motif: string | null, force: boolean): ReportCampaignDetail {
  const c = campaignOf(year);
  const reopen = c.statut === 'CLOTUREE' && statut === 'REVUE';
  if (reopen && !motif) throw new Error('motif');
  if (!reopen) {
    const check = mockTransitionChecks(year).find(t => t.from === c.statut && t.to === statut);
    if (!check) throw new Error('transition');
    if (!check.pret && (!force || !check.forcable || !motif)) throw new Error('conditions');
  }
  mockSetCampaignStatus(year, statut, motif);
  if (reopen) c.cloture = null;
  const x = extraOf(year);
  x.historique = [...x.historique.filter(h => !reopen || h.etape !== 'CLOTUREE'), {
    etape: statut, date: new Date().toISOString(), auteur: ADMINISTRATION, motif, force: force && !reopen, compteRendu: null,
  }];
  return mockCampaignDetail(year);
}

export function mockSaveSettings(year: number, s: CampaignSettings): ReportCampaignDetail {
  const c = campaignOf(year);
  Object.assign(c, { ouverture: s.ouverture, finSaisie: s.finSaisie, finRevue: s.finRevue, cloturePrevue: s.cloturePrevue, arreteBudget: s.arreteBudget });
  const owners = ownersOf(year);
  const neant = (NEANT[year] ??= new Set());
  for (const r of s.rubriques) {
    owners.set(r.code, r.responsable);
    if (r.neant) neant.add(r.code); else neant.delete(r.code);
  }
  extraOf(year).relances = { actives: s.relances.actives, joursAvant: [...s.relances.joursAvant] };
  pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', libelle: `Campagne ${year} : paramètres modifiés`, entiteId: year });
  return mockCampaignDetail(year);
}

/** Données permanentes reprises de l'année précédente : membres toujours actifs et identité de la structure. */
export function mockCarryOver(year: number, apercu: boolean): CarryOverPreview {
  if (!CAMPAIGNS.some(c => c.annee === year - 1)) throw new Error('404');
  const start = `${year}-01-01`;
  const doctorants = (mockStudents('doctorants') as Doctorant[]).filter(d => d.dateInscription < start && (!d.dateSoutenance || d.dateSoutenance >= start));
  const preview: CarryOverPreview = {
    source: year - 1,
    elements: [
      { label: 'Enseignants-chercheurs toujours actifs', nombre: PEOPLE.filter(p => (p.statut ?? 'ACTIF') === 'ACTIF').length },
      { label: 'Doctorants toujours inscrits', nombre: doctorants.length },
      { label: 'Cadres toujours en poste', nombre: mockCadres().filter(c => c.statut === 'ACTIF').length },
      { label: 'Identité de la structure (F1)', nombre: 1 },
    ],
    dejaRepris: extraOf(year).reprise,
  };
  if (!apercu) {
    extraOf(year).reprise = new Date().toISOString();
    pushAudit({ action: 'IMPORT', entite: 'RAPPORT', libelle: `Campagne ${year} : reprise des données permanentes de ${year - 1}`, entiteId: year });
  }
  return preview;
}

// ── Enregistrements ──────────────────────────────────────────────────
type Line = ReturnType<typeof lines>[number];

function toRecord(l: Line, locked: boolean, me: string): ReportRecord {
  const etat: RecordState = l.status === 'VALIDE' && locked ? 'VERROUILLE' : l.status;
  return {
    id: l.id, section: l.section, intitule: l.element, personne: l.person ? { nom: l.person, photoUrl: null } : null, axe: l.axe,
    auteur: l.owner, etat, creeLe: l.created, soumisLe: l.submitted, valideLe: l.validated, motif: l.status === 'REJETE' ? l.motif : null,
    mienne: !!me && norm(l.owner) === norm(me), validePar: l.validator ?? null, pieceJointe: attachmentOf(l),
  };
}

/** Pièce justificative : PDF de la publication (F7, F9) ou convention signée (F16). */
export function attachmentOf(l: Line): RecordAttachment | null {
  if (l.section === 'F16' && l.valeurs?.['fichier']) return { nom: 'Convention signée.pdf', url: l.valeurs['fichier']! };
  if ((l.section === 'F7' || l.section === 'F9') && l.ref.startsWith('p-')) {
    const p = mockAllPublications().find(x => `p-${x.id}` === l.ref);
    return p?.pdfUrl ? { nom: `${p.titre.slice(0, 40)}.pdf`, url: p.pdfUrl } : null;
  }
  return null;
}

/** `mine` : seulement les lignes du compte connecté (chercheur). */
export function mockRecords(year: number, me: string, mine: boolean): RecordPage {
  const locked = campaignOf(year).verrouillee;
  const items = lines(year).map(l => toRecord(l, locked, me)).filter(r => !mine || r.mienne);
  return { items, total: items.length, page: 0, size: items.length };
}

export function mockSetRecordStatus(year: number, id: string, etat: 'BROUILLON' | 'SOUMIS' | 'VALIDE' | 'REJETE', motif: string | null, actor = ADMINISTRATION): ReportRecord {
  const c = campaignOf(year);
  if (c.verrouillee) throw new Error('verrouillee');
  const l = lines(year).find(x => x.id === id);
  if (!l) throw new Error('404');
  if (etat === 'REJETE' && !motif?.trim()) throw new Error('motif');
  const now = new Date().toISOString();
  const undo = etat === 'SOUMIS' && (l.status === 'VALIDE' || l.status === 'REJETE');
  l.status = etat;
  if (etat === 'SOUMIS') { if (!undo) l.submitted = now; l.motif = null; l.validated = null; l.validator = null; }
  if (etat === 'VALIDE') { l.validated = now; l.validator = actor; }
  if (etat === 'REJETE') { l.motif = motif!.trim(); l.validated = null; l.validator = null; }
  if (etat === 'BROUILLON') { l.submitted = null; }
  l.history = [...(l.history ?? []), { etat, date: now, auteur: actor, motif: etat === 'REJETE' ? l.motif : undo ? 'Action annulée' : null }];
  const verb = { BROUILLON: 'retiré (brouillon)', SOUMIS: undo ? 'remis en attente' : 'soumis', VALIDE: 'validé', REJETE: 'rejeté' }[etat];
  pushAudit({
    action: etat === 'VALIDE' ? 'VALIDATION' : etat === 'REJETE' ? 'REJET' : 'MODIFICATION', entite: 'RAPPORT',
    libelle: `Rapport ${year} · ${l.section} · ${l.element} ${verb}`, entiteId: year, motif,
  });
  return toRecord(l, false, '');
}

export function mockBulkValidate(year: number, ids: string[]): { valides: number } {
  if (campaignOf(year).verrouillee) throw new Error('verrouillee');
  const now = new Date().toISOString();
  const list = lines(year).filter(l => ids.includes(l.id) && l.status === 'SOUMIS');
  list.forEach(l => {
    l.status = 'VALIDE'; l.validated = now; l.validator = ADMINISTRATION;
    l.history = [...(l.history ?? []), { etat: 'VALIDE', date: now, auteur: ADMINISTRATION, motif: null }];
  });
  pushAudit({ action: 'VALIDATION', entite: 'RAPPORT', libelle: `Rapport ${year} : validation en lot de ${list.length} ligne(s)`, entiteId: year });
  return { valides: list.length };
}

// ── Points d'attention et tâches ─────────────────────────────────────
export function mockAlerts(year: number): AttentionPoint[] {
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  const enrolled = <T extends { dateInscription: string; dateSoutenance: string | null }>(l: T[]) =>
    l.filter(s => s.dateInscription <= end && (!s.dateSoutenance || s.dateSoutenance >= start));
  const detail = mockCampaignDetail(year);
  return attentionPoints({
    year,
    doctorants: enrolled(mockStudents('doctorants') as (Doctorant & { cin: string | null })[]),
    masteriens: enrolled(mockStudents('masteriens') as (Masterien & { cin: string | null })[]),
    cadres: mockCadres().filter(c => c.statut === 'ACTIF'),
    publications: mockAllPublications().filter(p => p.date.startsWith(String(year))).map(p => ({ interne: p.auteurs.some(a => !!a.slug) })),
    rubriques: detail.parametres.rubriques,
    records: mockRecords(year, '', false).items,
  });
}

export function mockCampaignTasks(year: number, me: string, rights: CampaignRights): CampaignTask[] {
  return campaignTasks({
    campaign: mockCampaignDetail(year), sections: mockProgress(year, me).sections,
    records: mockRecords(year, me, !rights.seeAll).items, rights, me,
  });
}
