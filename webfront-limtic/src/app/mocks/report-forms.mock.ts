/**
 * JEU DE DONNÉES FICTIF — développement uniquement (`environment.useMocks`).
 * Écrans « Formulaires » et « Validation » du rapport : lignes de chaque rubrique avec les cellules du
 * tableau du rapport, construites à partir des autres jeux fictifs (chercheurs, doctorants, cadres,
 * mastériens, publications, événements, projets) avec `section-cells.ts`. Les rubriques propres au rapport
 * (F2, F8, F10, F11, F12, F16, F18) ne contiennent que ce qui est saisi pendant la session, hormis les deux
 * conventions du jeu commun : aucun texte ni montant n'est inventé.
 */
import {
  BudgetForm, RecordDetail, RecordEvent, RecordState, ResumeForm, SectionCode, SectionRow,
} from '../models/report.model';
import { Doctorant, Masterien } from '../models/student.model';
import { SECTION_CONFIG } from '../report/report-sections.config';
import {
  Cells, cellsCadre, cellsChapitre, cellsChercheur, cellsDoctorant, cellsEvenement, cellsMastere, cellsMasterien, cellsProjet,
  cellsPublication, cellsSaisie, cellsThese, rowTitle,
} from '../report/section-cells';
import { CAMPAIGNS, CONVENTIONS, lines } from './report.mock';
import { attachmentOf, mockSetRecordStatus } from './report-campaign.mock';
import { PEOPLE, mockAllPublications } from './researchers.mock';
import { mockAdminList as mockStudents } from './students.mock';
import { mockCadres } from './cadres.mock';
import { mockAdminEvents } from './events.mock';
import { mockAdminList as mockProjects } from './projects.mock';
import { pushAudit } from './audit.mock';

type Line = ReturnType<typeof lines>[number];

const ADMINISTRATION = 'Salma Riahi';
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const campaignOf = (year: number) => {
  const c = CAMPAIGNS.find(x => x.annee === year);
  if (!c) throw new Error('404');
  return c;
};

type StudentAdmin<T> = T & { id: number; cin: string | null };

/** Fiche d'origine et cellules d'une ligne liée aux données du site, à partir de la clé de l'élément. */
function siteCells(l: Line): { cells: Cells; origine: SectionRow['origine'] } | null {
  const [kind, ...rest] = l.ref.split('-');
  const id = rest.join('-');
  const doc = () => (mockStudents('doctorants') as StudentAdmin<Doctorant>[]).find(d => String(d.id) === id);
  const mas = () => (mockStudents('masteriens') as StudentAdmin<Masterien>[]).find(m => String(m.id) === id);
  switch (kind) {
    case 'c': {
      const p = PEOPLE.find(x => x.slug === id);
      return p ? { cells: cellsChercheur({ ...p, etablissement: p.etab ?? 'ISI, Université de Tunis El Manar' }), origine: { ecran: 'Chercheurs', route: '/admin/chercheurs', id } } : null;
    }
    case 'd': { const d = doc(); return d ? { cells: cellsDoctorant(d), origine: { ecran: 'Doctorants', route: '/admin/doctorants', id: d.id } } : null; }
    case 't': {
      const d = doc();
      return d ? { cells: cellsThese({ ...d, directeurs: d.directeurs }), origine: { ecran: 'Doctorants', route: '/admin/doctorants', id: d.id } } : null;
    }
    case 'm': { const m = mas(); return m ? { cells: cellsMasterien(m), origine: { ecran: 'Mastériens', route: '/admin/masteriens', id: m.id } } : null; }
    case 's': { const m = mas(); return m ? { cells: cellsMastere(m), origine: { ecran: 'Mastériens', route: '/admin/masteriens', id: m.id } } : null; }
    case 'k': {
      const c = mockCadres().find(x => String(x.id) === id);
      return c ? { cells: cellsCadre(c), origine: { ecran: 'Cadres', route: '/admin/cadres', id: c.id } } : null;
    }
    case 'p': {
      const p = mockAllPublications().find(x => String(x.id) === id);
      if (!p) return null;
      return { cells: l.section === 'F9' ? cellsChapitre(p) : cellsPublication(p), origine: { ecran: 'Publications', route: '/admin/publications', id: p.id } };
    }
    case 'e': {
      const e = mockAdminEvents().find(x => String(x.id) === id);
      return e ? { cells: cellsEvenement(e), origine: { ecran: 'Événements', route: `/admin/evenements/${e.id}`, id: e.id } } : null;
    }
    case 'j': {
      const p = mockProjects().find(x => String(x.id) === id);
      return p ? { cells: cellsProjet(p), origine: { ecran: 'Projets', route: `/admin/projets/${p.id}`, id: p.id } } : null;
    }
    default: return null;
  }
}

/** Valeurs de saisie : conventions du jeu commun (objet et dates connus, le reste à compléter). */
function valuesOf(l: Line): Record<string, string | null> {
  if (l.valeurs) return l.valeurs;
  if (l.section === 'F16' && l.ref.startsWith('v-')) {
    const c = CONVENTIONS[Number(l.ref.slice(2))];
    l.valeurs = c ? { annee: c.dateSignature.slice(0, 4), reference: null, type: null, partenaire: null, pays: null, objet: c.nom, debut: c.dateSignature, fin: c.dateFin, fichier: null } : {};
    return l.valeurs;
  }
  return {};
}

function toRow(year: number, l: Line, me: string): SectionRow {
  const linked = SECTION_CONFIG.get(l.section)?.source.kind === 'site';
  const site = linked ? siteCells(l) : null;
  const valeurs = linked ? null : valuesOf(l);
  const cells = site?.cells ?? (valeurs ? cellsSaisie(l.section, valeurs) : {});
  const locked = campaignOf(year).verrouillee;
  const etat: RecordState = l.status === 'VALIDE' && locked ? 'VERROUILLE' : l.status;
  return {
    id: l.id, code: l.section, intitule: linked ? l.element : rowTitle(l.section, cells), cellules: cells, valeurs, etat,
    auteur: l.owner, creeLe: l.created, soumisLe: l.submitted, validePar: l.validator ?? null, valideLe: l.validated,
    motif: l.status === 'REJETE' ? l.motif : null, mienne: !!me && norm(l.owner) === norm(me),
    origine: site?.origine ?? null, pieceJointe: attachmentOf(l), annee: year,
  };
}

export function mockSectionRows(year: number, code: SectionCode, me: string, mine: boolean): SectionRow[] {
  campaignOf(year);
  return lines(year).filter(l => l.section === code).map(l => toRow(year, l, me)).filter(r => !mine || r.mienne);
}

function historyOf(l: Line): RecordEvent[] {
  const base: RecordEvent[] = [{ etat: 'CREE', date: l.created, auteur: l.owner, motif: null }];
  const session = l.history ?? [];
  if (!session.length) {
    if (l.submitted) base.push({ etat: 'SOUMIS', date: l.submitted, auteur: l.owner, motif: null });
    if (l.status === 'REJETE') base.push({ etat: 'REJETE', date: l.submitted ?? l.created, auteur: ADMINISTRATION, motif: l.motif });
    if (l.validated) base.push({ etat: 'VALIDE', date: l.validated, auteur: l.validator ?? ADMINISTRATION, motif: null });
  } else if (l.submitted && session[0].etat !== 'SOUMIS' && Date.parse(l.submitted) < Date.parse(session[0].date)) {
    base.push({ etat: 'SOUMIS', date: l.submitted, auteur: l.owner, motif: null });
  }
  return [...base, ...session].sort((a, b) => a.date.localeCompare(b.date));
}

export function mockRecordDetail(year: number, id: string, me: string): RecordDetail {
  const l = lines(year).find(x => x.id === id);
  if (!l) throw new Error('404');
  const row = toRow(year, l, me);
  const twin = lines(year).find(x => x.id !== l.id && x.section === l.section && norm(x.element) === norm(l.element));
  return { row, historique: historyOf(l), doublon: twin ? `Même intitulé que « ${twin.element} » dans la rubrique ${l.section}` : null };
}

// ── Rubriques propres au rapport ─────────────────────────────────────
const assertOpen = (year: number) => {
  const c = campaignOf(year);
  if (c.verrouillee || c.statut === 'PREPARATION') throw new Error('verrouillee');
};

/** POST /api/forms/{code} (création, `id` nul) ou PUT (modification) : une ligne validée repasse « Soumis ». */
export function mockSaveFormRecord(year: number, code: SectionCode, valeurs: Record<string, string | null>, id: string | null, me: string): SectionRow {
  assertOpen(year);
  const all = lines(year);
  const now = new Date().toISOString();
  const author = me || ADMINISTRATION;
  let l = id ? all.find(x => x.id === id) : undefined;
  if (id && !l) throw new Error('404');
  if (!l) {
    const ref = `saisie-${Date.now().toString(36)}`;
    l = {
      id: `${year}-${code}-${ref}`, section: code, element: '', owner: author, status: 'BROUILLON', created: now, validated: null, motif: null, ref,
      submitted: null, person: null, axe: null, valeurs: {}, validator: null, history: [],
    };
    all.push(l);
  } else if (l.status === 'VALIDE') {
    l.status = 'SOUMIS';
    l.submitted = now;
    l.validated = null;
    l.validator = null;
    l.history = [...(l.history ?? []), { etat: 'SOUMIS', date: now, auteur: author, motif: 'Modifiée après validation' }];
  }
  l.valeurs = { ...valeurs };
  l.element = rowTitle(code, cellsSaisie(code, l.valeurs));
  if (id) l.history = [...(l.history ?? []), { etat: 'MODIFIE', date: now, auteur: author, motif: null }];
  pushAudit({ action: id ? 'MODIFICATION' : 'CREATION', entite: 'RAPPORT', libelle: `Rapport ${year} · ${code} · ${l.element}`, entiteId: year });
  return toRow(year, l, me);
}

export function mockDeleteFormRecord(year: number, id: string): void {
  assertOpen(year);
  const all = lines(year);
  const i = all.findIndex(x => x.id === id);
  if (i < 0) throw new Error('404');
  const [l] = all.splice(i, 1);
  pushAudit({ action: 'SUPPRESSION', entite: 'RAPPORT', libelle: `Rapport ${year} · ${l.section} · ${l.element}`, entiteId: year });
}

const lineOf = (year: number, code: SectionCode) => {
  const l = lines(year).find(x => x.section === code);
  if (!l) throw new Error('404');
  return l;
};

const meta = (l: Line) => ({
  etat: (l.status === 'VALIDE' && campaignOf(Number(l.id.slice(0, 4))).verrouillee ? 'VERROUILLE' : l.status) as RecordState,
  motif: l.status === 'REJETE' ? l.motif : null,
  misAJourPar: l.history?.at(-1)?.auteur ?? null,
  misAJourLe: l.history?.at(-1)?.date ?? null,
});

export function mockResume(year: number): ResumeForm {
  const l = lineOf(year, 'F2');
  const v = l.valeurs ?? {};
  return { historique: v['historique'] ?? '', thematiques: v['thematiques'] ?? '', bilan: v['bilan'] ?? '', ...meta(l) };
}

export function mockSaveResume(year: number, form: Pick<ResumeForm, 'historique' | 'thematiques' | 'bilan'>, submit: boolean, me: string): ResumeForm {
  assertOpen(year);
  if ([form.historique, form.thematiques, form.bilan].some(t => t.length > 500)) throw new Error('limite');
  const l = lineOf(year, 'F2');
  l.valeurs = { historique: form.historique, thematiques: form.thematiques, bilan: form.bilan };
  l.history = [...(l.history ?? []), { etat: 'MODIFIE', date: new Date().toISOString(), auteur: me || ADMINISTRATION, motif: null }];
  if (submit || l.status === 'VALIDE') mockSetRecordStatus(year, l.id, 'SOUMIS', null, me || ADMINISTRATION);
  else pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', libelle: `Rapport ${year} · F2 · résumé enregistré`, entiteId: year });
  return mockResume(year);
}

export function mockBudget(year: number): BudgetForm {
  const l = lineOf(year, 'F18');
  const raw = l.valeurs?.['lignes'];
  return { lignes: raw ? JSON.parse(raw) : [], arrete: campaignOf(year).arreteBudget, ...meta(l) };
}

export function mockSaveBudget(year: number, lignes: BudgetForm['lignes'], submit: boolean, me: string): BudgetForm {
  assertOpen(year);
  const l = lineOf(year, 'F18');
  l.valeurs = { lignes: JSON.stringify(lignes) };
  l.history = [...(l.history ?? []), { etat: 'MODIFIE', date: new Date().toISOString(), auteur: me || ADMINISTRATION, motif: null }];
  if (submit || l.status === 'VALIDE') mockSetRecordStatus(year, l.id, 'SOUMIS', null, me || ADMINISTRATION);
  else pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', libelle: `Rapport ${year} · F18 · budget enregistré`, entiteId: year });
  return mockBudget(year);
}

/** POST /api/report/{year}/records/bulk-status { ids, etat, motif } */
export function mockBulkStatus(year: number, ids: string[], etat: 'VALIDE' | 'REJETE', motif: string | null, actor: string): { traites: number } {
  if (etat === 'REJETE' && !motif?.trim()) throw new Error('motif');
  const targets = lines(year).filter(l => ids.includes(l.id) && l.status === 'SOUMIS');
  targets.forEach(l => mockSetRecordStatus(year, l.id, etat, motif, actor || ADMINISTRATION));
  return { traites: targets.length };
}
