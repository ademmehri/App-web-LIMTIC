/**
 * JEU DE DONNÉES FICTIF — développement uniquement (`environment.useMocks`).
 * Écran « Rapports » : versions générées, fichiers, tâches de génération, téléchargements et dépôt de la
 * version signée. Aucun fichier n'est réellement produit : la génération officielle est faite par le serveur
 * (docs/backend-todo.md, Y-20). Tailles et empreintes sont fictives ; les quatre versions de départ reprennent
 * celles du tableau de bord.
 */
import {
  DownloadEvent, FileFormat, GenerateRequest, GenerationTask, ReportFile, ReportFormat, ReportVersion, ReportVersionDetail, SignedLink,
} from '../models/report.model';
import { checkCounts } from '../report/report-checks';
import { CAMPAIGNS, lines } from './report.mock';
import { mockCheckResults } from './report-checks.mock';
import { pushAudit } from './audit.mock';

const EXT: Record<FileFormat, string> = { DOCX: 'docx', PDF: 'pdf', XLSX: 'xlsx', ZIP: 'zip' };
/** Durée de production fictive, en millisecondes. */
const DURATION: Record<FileFormat, number> = { XLSX: 3500, DOCX: 5500, PDF: 7000, ZIP: 2000 };

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const hex = (seed: string) => Array.from({ length: 8 }, (_, i) => hash(`${seed}:${i}`).toString(16).padStart(8, '0')).join('');

export function fileName(annee: number, numero: number, final: boolean, withCin: boolean, format: FileFormat): string {
  return `LIMTIC_Rapport_activite_${annee}_v${numero}_${final ? 'finale' : 'provisoire'}${withCin ? '_avec_CIN' : ''}.${EXT[format]}`;
}

/** Taille fictive, proportionnelle au nombre de lignes de la campagne. */
function sizeOf(annee: number, format: FileFormat, formats: FileFormat[]): number {
  const n = lines(annee).length;
  const base: Record<Exclude<FileFormat, 'ZIP'>, number> = { DOCX: 180_000 + n * 1_400, PDF: 260_000 + n * 2_100, XLSX: 40_000 + n * 380 };
  if (format !== 'ZIP') return base[format];
  return Math.round(formats.filter((f): f is Exclude<FileFormat, 'ZIP'> => f !== 'ZIP').reduce((t, f) => t + base[f], 0) * 0.82);
}

interface Store { versions: ReportVersionDetail[]; downloads: Map<number, DownloadEvent[]>; nextVersion: number; nextFile: number }

const STAFF = ['Karim Mansouri', 'Salma Riahi', 'Leïla Haddad', 'Nadia Chaabane'];

function seed(): Store {
  const store: Store = { versions: [], downloads: new Map(), nextVersion: 6, nextFile: 1 };
  const day = (plus: number) => new Date(Date.now() + plus * 86_400_000).toISOString();
  const add = (id: number, annee: number, numero: number, nature: 'PROVISOIRE' | 'FINALE', formats: FileFormat[], date: string, auteur: string, downloads: number) => {
    const fichiers = formats.map((format, i) => {
      const f = file(store, id, annee, numero, nature === 'FINALE', false, format, formats, date);
      const count = Math.floor(downloads / formats.length) + (i < downloads % formats.length ? 1 : 0);
      const events = Array.from({ length: count }, (_, k) => ({
        par: STAFF[hash(`${f.id}-${k}`) % STAFF.length],
        le: new Date(Date.parse(date) + (k + 1) * 3_600_000 * (3 + (hash(`${f.id}${k}`) % 30))).toISOString(),
      })).filter(e => Date.parse(e.le) < Date.now());
      store.downloads.set(f.id, events);
      return f;
    });
    store.versions.push({ id, numero, annee, nature, avecCin: false, date, auteur, fichiers, signe: null, archivee: false });
  };
  add(2, 2025, 1, 'PROVISOIRE', ['PDF'], '2025-12-12T10:30:00Z', 'Salma Riahi', 4);
  add(3, 2025, 2, 'FINALE', ['DOCX', 'PDF', 'XLSX'], '2026-01-20T15:10:00Z', 'Karim Mansouri', 9);
  add(4, 2026, 1, 'PROVISOIRE', ['XLSX'], day(-12), 'Leïla Haddad', 1);
  add(5, 2026, 2, 'PROVISOIRE', ['PDF', 'XLSX'], day(-3), 'Salma Riahi', 2);
  return store;
}

function file(store: Store, versionId: number, annee: number, numero: number, final: boolean, withCin: boolean, format: FileFormat, formats: FileFormat[], date: string): ReportFile {
  const nom = fileName(annee, numero, final, withCin, format);
  return { id: store.nextFile++, versionId, format, nom, taille: sizeOf(annee, format, formats), sha256: hex(`${nom}|${date}`), telechargements: 0, telechargeParMoi: false };
}

let STORE: Store | null = null;
const store = () => (STORE ??= seed());

const withCounts = (f: ReportFile, me: string): ReportFile => {
  const events = store().downloads.get(f.id) ?? [];
  return { ...f, telechargements: events.length, telechargeParMoi: !!me && events.some(e => e.par === me) };
};

/** GET /api/report/{year}/versions?detail=true — `canCin` faux : versions avec CIN retirées par le serveur. */
export function mockVersionDetails(year: number, me: string, canCin: boolean): ReportVersionDetail[] {
  return store().versions
    .filter(v => v.annee === year && (canCin || !v.avecCin))
    .map(v => ({ ...v, fichiers: v.fichiers.map(f => withCounts(f, me)), signe: v.signe ? withCounts(v.signe, me) : null }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Format résumé du tableau de bord (GET /api/report/{year}/versions). */
export function mockVersionSummaries(year: number): ReportVersion[] {
  return mockVersionDetails(year, '', true).filter(v => !v.archivee).map(v => ({
    id: v.id,
    nom: `Rapport d’activité ${v.annee} v${v.numero}${v.nature === 'FINALE' ? '' : ' (provisoire)'}`,
    nature: v.nature,
    formats: v.fichiers.map(f => f.format).filter((f): f is ReportFormat => f !== 'ZIP'),
    date: v.date, auteur: v.auteur, etat: 'PRETE',
    telechargements: v.fichiers.reduce((n, f) => n + f.telechargements, 0),
  }));
}

// ── Génération ───────────────────────────────────────────────────────
interface Task {
  id: string;
  annee: number;
  req: GenerateRequest;
  auteur: string;
  numero: number;
  started: Map<FileFormat, number>;
  cancelled: boolean;
  versionId: number | null;
}

const TASKS = new Map<string, Task>();

/** POST /api/report/{year}/generate — refus d'une version finale tant qu'il reste un contrôle bloquant. */
export function mockGenerate(year: number, req: GenerateRequest, auteur: string): { tacheId: string } {
  const c = CAMPAIGNS.find(x => x.annee === year);
  if (!c) throw new Error('404');
  if (!req.formats.length) throw new Error('formats');
  if (req.final) {
    if (c.statut !== 'REVUE' && c.statut !== 'CLOTUREE') throw new Error('final-statut');
    if (checkCounts(mockCheckResults(year)).bloquants > 0) throw new Error('final-bloquants');
  }
  const numero = Math.max(0, ...store().versions.filter(v => v.annee === year).map(v => v.numero)) + 1;
  const id = `t${Date.now().toString(36)}`;
  const now = Date.now();
  TASKS.set(id, { id, annee: year, req, auteur: auteur || 'Salma Riahi', numero, started: new Map(req.formats.map(f => [f, now])), cancelled: false, versionId: null });
  return { tacheId: id };
}

/** GET /api/report/tasks/{id} */
export function mockTask(id: string): GenerationTask {
  const t = TASKS.get(id);
  if (!t) throw new Error('404');
  const now = Date.now();
  const parts = t.req.formats.filter(f => f !== 'ZIP');
  const progressOf = (f: FileFormat): number => {
    if (f === 'ZIP' && parts.length) {
      const others = parts.map(progressOf);
      if (others.some(p => p < 100)) return 0;
      const ready = Math.max(...parts.map(p => t.started.get(p)! + DURATION[p]));
      return Math.min(100, Math.round(((now - ready) / DURATION.ZIP) * 100));
    }
    return Math.min(100, Math.round(((now - t.started.get(f)!) / DURATION[f]) * 100));
  };
  const files = t.req.formats.map(format => {
    const p = progressOf(format);
    const etat: GenerationTask['fichiers'][number]['etat'] = p >= 100 ? 'PRET' : t.cancelled ? 'ANNULE' : p > 0 ? 'EN_COURS' : 'EN_ATTENTE';
    return {
      format, nom: fileName(t.annee, t.numero, t.req.final, t.req.withCin, format), progression: p, etat,
      taille: etat === 'PRET' ? sizeOf(t.annee, format, t.req.formats) : null, erreur: null, fichierId: null as number | null,
    };
  });
  const done = files.every(f => f.etat === 'PRET');
  if (done && !t.versionId && !t.cancelled) finish(t);
  const version = t.versionId ? store().versions.find(v => v.id === t.versionId) : null;
  files.forEach(f => { f.fichierId = version?.fichiers.find(x => x.format === f.format)?.id ?? null; });
  return { id, annee: t.annee, etat: t.cancelled ? 'ANNULEE' : done ? 'TERMINEE' : 'EN_COURS', versionId: t.versionId, fichiers: files };
}

function finish(t: Task): void {
  const s = store();
  const id = s.nextVersion++;
  const date = new Date().toISOString();
  const fichiers = t.req.formats.map(f => file(s, id, t.annee, t.numero, t.req.final, t.req.withCin, f, t.req.formats, date));
  fichiers.forEach(f => s.downloads.set(f.id, []));
  s.versions.push({ id, numero: t.numero, annee: t.annee, nature: t.req.final ? 'FINALE' : 'PROVISOIRE', avecCin: t.req.withCin, date, auteur: t.auteur, fichiers, signe: null, archivee: false });
  t.versionId = id;
  pushAudit({
    action: 'RAPPORT', entite: 'RAPPORT', entiteId: t.annee,
    libelle: `Rapport ${t.annee} : génération v${t.numero} ${t.req.final ? 'finale' : 'provisoire'} (${t.req.formats.join(', ')}, ${t.req.withCin ? 'avec' : 'sans'} CIN)`,
  });
}

/** DELETE /api/report/tasks/{id} — les fichiers déjà prêts sont abandonnés avec la tâche. */
export function mockCancelTask(id: string): GenerationTask {
  const t = TASKS.get(id);
  if (!t) throw new Error('404');
  t.cancelled = true;
  pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', entiteId: t.annee, libelle: `Rapport ${t.annee} : génération v${t.numero} annulée` });
  return mockTask(id);
}

/** POST /api/report/tasks/{id}/files/{format}/retry */
export function mockRetryFile(id: string, format: FileFormat): GenerationTask {
  const t = TASKS.get(id);
  if (!t) throw new Error('404');
  t.started.set(format, Date.now());
  return mockTask(id);
}

// ── Téléchargements, version signée, archivage ───────────────────────
function findFile(id: number): { v: ReportVersionDetail; f: ReportFile } {
  for (const v of store().versions) {
    const f = v.fichiers.find(x => x.id === id) ?? (v.signe?.id === id ? v.signe : undefined);
    if (f) return { v, f };
  }
  throw new Error('404');
}

/** GET /api/report/files/{id}/download — 403 pour une version avec CIN sans le rôle requis. */
export function mockDownload(id: number, me: string, canCin: boolean): SignedLink {
  const { v, f } = findFile(id);
  if (v.avecCin && !canCin) throw Object.assign(new Error('403'), { status: 403 });
  const events = store().downloads.get(f.id) ?? [];
  events.unshift({ par: me || 'Salma Riahi', le: new Date().toISOString() });
  store().downloads.set(f.id, events);
  pushAudit({ action: 'TELECHARGEMENT', entite: 'RAPPORT', entiteId: v.annee, libelle: `Rapport ${v.annee} : téléchargement de ${f.nom} (v${v.numero}, ${f.format}, ${v.avecCin ? 'avec' : 'sans'} CIN)` });
  return { url: null, expireLe: new Date(Date.now() + 10 * 60_000).toISOString() };
}

/** GET /api/report/files/{id}/downloads */
export function mockDownloads(id: number): DownloadEvent[] {
  findFile(id);
  return [...(store().downloads.get(id) ?? [])].sort((a, b) => b.le.localeCompare(a.le));
}

/** POST /api/report/versions/{id}/signed (multipart, PDF ≤ 20 Mo) */
export function mockUploadSigned(versionId: number, name: string, size: number): ReportVersionDetail {
  const s = store();
  const v = s.versions.find(x => x.id === versionId);
  if (!v) throw new Error('404');
  if (v.nature !== 'FINALE') throw new Error('finale');
  if (size > 20 * 1024 * 1024 || !name.toLowerCase().endsWith('.pdf')) throw new Error('fichier');
  const date = new Date().toISOString();
  const nom = `LIMTIC_Rapport_activite_${v.annee}_v${v.numero}_finale_signee.pdf`;
  v.signe = { id: s.nextFile++, versionId, format: 'PDF', nom, taille: size, sha256: hex(`${nom}|${date}|${name}`), telechargements: 0, telechargeParMoi: false };
  s.downloads.set(v.signe.id, []);
  pushAudit({ action: 'CREATION', entite: 'RAPPORT', entiteId: v.annee, libelle: `Rapport ${v.annee} : dépôt de la version signée (${name})` });
  return v;
}

/** DELETE /api/report/versions/{id}/signed */
export function mockRemoveSigned(versionId: number): ReportVersionDetail {
  const v = store().versions.find(x => x.id === versionId);
  if (!v?.signe) throw new Error('404');
  v.signe = null;
  pushAudit({ action: 'SUPPRESSION', entite: 'RAPPORT', entiteId: v.annee, libelle: `Rapport ${v.annee} : version signée retirée` });
  return v;
}

/** PATCH /api/report/versions/{id}/archive — la version finale ne s'archive pas. */
export function mockArchive(versionId: number): ReportVersionDetail {
  const v = store().versions.find(x => x.id === versionId);
  if (!v) throw new Error('404');
  if (v.nature === 'FINALE') throw new Error('finale');
  v.archivee = true;
  pushAudit({ action: 'MODIFICATION', entite: 'RAPPORT', entiteId: v.annee, libelle: `Rapport ${v.annee} : version v${v.numero} archivée` });
  return v;
}
