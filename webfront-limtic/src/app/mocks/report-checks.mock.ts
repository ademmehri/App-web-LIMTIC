/**
 * JEU DE DONNÉES FICTIF — développement uniquement (`environment.useMocks`).
 * Écrans « Contrôles », « Récapitulatif » et « Aperçu » du rapport : tout est dérivé des lignes des
 * rubriques (`report-forms.mock.ts`), des paramètres du site et de la direction. Les contrôles sont ceux de
 * `report-checks.config.ts`, évalués par `report-checks.ts` ; seuls les motifs d'avertissement ignoré sont
 * conservés pendant la session.
 */
import {
  CheckResult, ReportChecksDetail, ReportPreviewData, ReportSummaryDetail, SectionCode, SectionRow,
} from '../models/report.model';
import { Doctorant } from '../models/student.model';
import { CheckDataset, checkId, runChecks } from '../report/report-checks';
import { CHECK_RULE, CheckCode } from '../report/report-checks.config';
import { SECTION_ORDER, SUMMARY_LINES } from '../report/report-sections.config';
import { CAMPAIGNS, countedLines, lines, mockProgress, mockSummary } from './report.mock';
import { mockBudget, mockResume, mockSectionRows } from './report-forms.mock';
import { PEOPLE, mockAllPublications } from './researchers.mock';
import { mockAdminList as mockStudents } from './students.mock';
import { mockSiteSettings } from './settings.mock';
import { mockDirector } from './director.mock';
import { pushAudit } from './audit.mock';

const ADMINISTRATION = 'Salma Riahi';
const IGNORES = new Map<number, Record<string, CheckResult['ignore']>>();
const LAST_RUN = new Map<number, string>();

const campaignOf = (year: number) => {
  const c = CAMPAIGNS.find(x => x.annee === year);
  if (!c) throw new Error('404');
  return c;
};

function rowsOf(year: number): Partial<Record<SectionCode, SectionRow[]>> {
  return Object.fromEntries(SECTION_ORDER.map(code => [code, mockSectionRows(year, code, '', false)]));
}

/** Page de garde : paramètres généraux et direction ; le code de la structure n'existe pas encore (Y-19). */
function identityOf(): Record<string, string | null> {
  const s = mockSiteSettings();
  const d = mockDirector();
  const c = s.contact;
  return {
    denomination: s.identite.nom || null, acronyme: s.identite.acronyme || null, code: null,
    etablissement: s.identite.etablissement || null, universite: s.identite.universite || null,
    chef: d ? `${d.chercheur.prenom} ${d.chercheur.nom}` : null, fonction: d?.fonction ?? null,
    telephone: c?.telephone ?? null, email: c?.email ?? null,
    adresse: c ? [c.adresse, c.codePostal, c.ville].filter(Boolean).join(', ') || null : null,
    logo: s.logos.clair,
  };
}

function datasetOf(year: number): CheckDataset {
  const rows = rowsOf(year);
  const doctorants = mockStudents('doctorants') as (Doctorant & { id: number })[];
  const parcours: CheckDataset['parcours'] = {};
  for (const r of [...(rows.F4 ?? []), ...(rows.F13 ?? [])]) {
    const d = doctorants.find(x => String(x.id) === String(r.origine?.id));
    if (d) parcours[r.id] = { inscription: d.dateInscription, soutenance: d.dateSoutenance };
  }
  const resume = mockResume(year);
  return {
    annee: year, progress: mockProgress(year, '').sections, rows, identite: identityOf(),
    resume: { historique: resume.historique, thematiques: resume.thematiques, bilan: resume.bilan },
    budget: mockBudget(year).lignes, summary: mockSummary(year), parcours, ignores: IGNORES.get(year) ?? {},
  };
}

export function mockCheckResults(year: number): CheckResult[] {
  campaignOf(year);
  return runChecks(datasetOf(year));
}

export function mockChecksDetail(year: number): ReportChecksDetail {
  const resultats = mockCheckResults(year);
  if (!LAST_RUN.has(year)) LAST_RUN.set(year, new Date(Date.now() - 42 * 60_000).toISOString());
  return { annee: year, executeLe: LAST_RUN.get(year)!, resultats };
}

/** POST /api/report/{year}/checks/run */
export function mockRunChecks(year: number): ReportChecksDetail {
  LAST_RUN.set(year, new Date().toISOString());
  pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', libelle: `Rapport ${year} : contrôles relancés`, entiteId: year });
  return mockChecksDetail(year);
}

/** PATCH /api/report/{year}/checks/{id}/ignore { motif } — `motif` vide : l'avertissement est rétabli. */
export function mockIgnoreCheck(year: number, id: string, motif: string | null): ReportChecksDetail {
  const [code, section] = id.split(':') as [CheckCode, SectionCode];
  const rule = CHECK_RULE.get(code);
  if (!rule || !rule.sections.includes(section) || checkId(code, section) !== id) throw new Error('404');
  if (rule.niveau === 'BLOQUANT') throw new Error('bloquant');
  const store = IGNORES.get(year) ?? {};
  if (motif?.trim()) store[id] = { motif: motif.trim(), par: ADMINISTRATION, le: new Date().toISOString() };
  else delete store[id];
  IGNORES.set(year, store);
  pushAudit({
    action: 'MODIFICATION', entite: 'RAPPORT', entiteId: year, motif: motif?.trim() || null,
    libelle: `Rapport ${year} : avertissement « ${rule.titre} » (${section}) ${motif?.trim() ? 'ignoré' : 'rétabli'}`,
  });
  return mockChecksDetail(year);
}

/** GET /api/report/{year}/summary?detail=true */
export function mockSummaryDetail(year: number): ReportSummaryDetail {
  const base = mockSummary(year);
  const cur = countedLines(year)!;
  const prev = base.precedent;
  return {
    ...base,
    calculeLe: new Date().toISOString(),
    lignes: SUMMARY_LINES.map(l => ({
      code: l.code, valeur: base.valeurs[l.key], precedent: prev ? prev[l.key] : null,
      elements: cur.get(l.code)!.map(x => ({ ligne: x.id, libelle: x.element })),
    })),
    axes: axesOf(cur.get('II-1')!.map(x => x.ref)),
  };
}

/** Une publication compte pour ses axes déclarés, sinon pour les axes de ses auteurs membres du laboratoire. */
function axesOf(refs: string[]): ReportSummaryDetail['axes'] {
  const pubs = mockAllPublications();
  const counts = new Map<string, number>();
  for (const ref of refs) {
    const p = pubs.find(x => `p-${x.id}` === ref);
    if (!p) continue;
    const names = new Set<string>((p.axes ?? []).map(a => a.nom));
    if (!names.size) {
      for (const a of p.auteurs) PEOPLE.find(x => x.slug && x.slug === a.slug)?.axes.forEach(ax => names.add(ax.nom));
    }
    names.forEach(n => counts.set(n, (counts.get(n) ?? 0) + 1));
  }
  return [...counts].map(([axe, publications]) => ({ axe, publications })).sort((a, b) => b.publications - a.publications);
}

/** GET /api/report/{year}/preview?format=json — seules les lignes validées (ou verrouillées) figurent au document. */
export function mockPreviewData(year: number): ReportPreviewData {
  const rows = rowsOf(year);
  const progress = mockProgress(year, '').sections;
  const resume = mockResume(year);
  const last = lines(year).map(l => l.validated ?? l.submitted ?? l.created).sort().pop() ?? null;
  return {
    annee: year, miseAJour: last, identite: identityOf(),
    resume: resume.historique || resume.thematiques || resume.bilan ? { historique: resume.historique, thematiques: resume.thematiques, bilan: resume.bilan } : null,
    sections: SECTION_ORDER.map(code => ({
      code, neant: progress.find(p => p.code === code)?.neant ?? false,
      lignes: (rows[code] ?? []).filter(r => r.etat === 'VALIDE' || r.etat === 'VERROUILLE'),
    })),
    budget: mockBudget(year).lignes,
    recapitulatif: mockSummaryDetail(year).lignes,
  };
}
