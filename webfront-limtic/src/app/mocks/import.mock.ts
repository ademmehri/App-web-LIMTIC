/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé seulement si `environment.useMocks` est vrai (environment.development.ts).
 * Simule POST /api/import/{type}/verification, POST /api/import/{type}, GET /api/import/taches/{id}
 * et DELETE /api/import/{id}. Les doctorants et mastériens importés rejoignent les données fictives.
 */
import { normalize } from '../admin/import/import-mapping';
import { summarize, validateRequest } from '../admin/import/import-validate';
import { ImportIssue, ImportRequest, ImportSummary, ImportTarget, ImportTask, ImportVerification } from '../models/import.model';
import { StudentType } from '../models/student.model';
import { pushAudit } from './audit.mock';
import { PEOPLE, slugify } from './researchers.mock';
import { mockCreateFromImport, mockUndoImport } from './students.mock';

const RESEARCHERS = new Map(PEOPLE.map(p => [normalize(`${p.prenom} ${p.nom}`), p.slug]));
/** Fiches « déjà présentes » : la ligne d'exemple des modèles (CIN 00000000, DOI d'exemple). */
const EXISTING = new Set(['cin:00000000', 'doi:10.1000/exemple.2025.001']);

const SUPERVISORS: Partial<Record<string, string>> = {
  directeurs: 'Directeur introuvable', encadrant: 'Encadrant introuvable', coEncadrants: 'Co-encadrant introuvable',
  responsable: 'Responsable introuvable',
};

function serverIssues(req: ImportRequest): ImportIssue[] {
  const out: ImportIssue[] = [];
  for (const t of req.tableaux) {
    for (const row of t.lignes) {
      for (const [field, label] of Object.entries(SUPERVISORS)) {
        for (const name of (row.valeurs[field] ?? '').split(' | ').filter(Boolean)) {
          if (!RESEARCHERS.has(normalize(name))) {
            out.push({ type: t.type, ligne: row.ligne, champ: field, valeur: name, niveau: 'ERREUR',
              message: `${label} : vérifiez le nom, « ${name} » ne correspond à aucun chercheur du laboratoire.` });
          }
        }
      }
      const key = row.valeurs['cin'] ? `cin:${row.valeurs['cin']}` : row.valeurs['doi'] ? `doi:${row.valeurs['doi'].toLowerCase()}` : '';
      if (key && EXISTING.has(key)) {
        const field = key.split(':')[0];
        out.push(req.mettreAJour
          ? { type: t.type, ligne: row.ligne, champ: field, valeur: row.valeurs[field], niveau: 'AVERTISSEMENT', message: 'Fiche existante : ses informations seront remplacées par celles du fichier.' }
          : { type: t.type, ligne: row.ligne, champ: field, valeur: row.valeurs[field], niveau: 'ERREUR', message: 'Une fiche existe déjà avec cette valeur : activez « Mettre à jour les fiches existantes » ou retirez la ligne.' });
      }
    }
  }
  return out;
}

export function mockVerify(req: ImportRequest): ImportVerification {
  const base = validateRequest(req);
  return summarize(base.lignesLues, [...base.problemes, ...serverIssues(req)]);
}

interface Job { req: ImportRequest; started: number; duration: number; total: number; summary: ImportSummary | null; importId: number }

const JOBS = new Map<string, Job>();
let nextImport = 310;

export function mockStart(req: ImportRequest): { tacheId: string } {
  const total = req.tableaux.reduce((n, t) => n + t.lignes.length, 0);
  const id = `t-${Date.now().toString(36)}`;
  JOBS.set(id, { req, started: Date.now(), duration: Math.min(6000, 1600 + total * 60), total, summary: null, importId: nextImport++ });
  return { tacheId: id };
}

const LABEL: Record<ImportTarget, string> = {
  chercheurs: 'chercheurs', doctorants: 'doctorants', masteriens: 'mastériens', cadres: 'cadres',
  publications: 'publications', evenements: 'événements', projets: 'projets',
};

function finish(job: Job): ImportSummary {
  const ignored = new Set((job.req.lignesIgnorees ?? []).map(l => `${l.type}:${l.ligne}`));
  const check = mockVerify(job.req);
  const errors = new Map<string, string>();
  for (const i of check.problemes) if (i.niveau === 'ERREUR' && !errors.has(`${i.type}:${i.ligne}`)) errors.set(`${i.type}:${i.ligne}`, i.message);

  let creees = 0;
  let misesAJour = 0;
  const rejets: ImportSummary['rejets'] = [];
  for (const t of job.req.tableaux) {
    for (const row of t.lignes) {
      const k = `${t.type}:${row.ligne}`;
      if (ignored.has(k) || errors.has(k)) { rejets.push({ type: t.type, ligne: row.ligne, message: errors.get(k) ?? 'Ligne écartée avant l’import.' }); continue; }
      const v = row.valeurs;
      if (EXISTING.has(`cin:${v['cin']}`) || EXISTING.has(`doi:${(v['doi'] ?? '').toLowerCase()}`)) { misesAJour++; continue; }
      creees++;
      if (t.type === 'doctorants' || t.type === 'masteriens') {
        mockCreateFromImport(t.type as StudentType, {
          nom: v['nom'] ?? '', prenom: v['prenom'] ?? '', email: v['email'] || null, sujet: v['sujet'] ?? '',
          encadrants: (v['directeurs'] ?? v['encadrant'] ?? '').split(' | ').filter(Boolean).map(n => RESEARCHERS.get(normalize(n)) ?? slugify(n)),
          coEncadrants: (v['coEncadrants'] ?? '').split(' | ').filter(Boolean).map(n => RESEARCHERS.get(normalize(n)) ?? slugify(n)),
          axe: null, etablissement: v['etablissement'] ?? '', dateInscription: v['dateInscription'] ?? '',
          anneeThese: v['anneeThese'] ? Number(v['anneeThese']) : null, promotion: v['promotion'] || null,
          cin: v['cin'] || null, validation: 'VALIDE',
        }, job.importId);
      }
    }
  }
  const types = job.req.tableaux.map(t => LABEL[t.type]);
  pushAudit({
    action: 'IMPORT', entite: 'RAPPORT', origine: 'IMPORT', libelle: `Import de ${types.join(', ')}`,
    entiteId: job.importId, fichier: job.req.fichier, lignes: job.total,
  });
  return {
    importId: job.importId, creees, misesAJour, rejetees: rejets.length, rejets, statutFiches: 'VALIDE',
    annulableJusqua: new Date(Date.now() + 86_400_000).toISOString(),
  };
}

export function mockTask(id: string): ImportTask {
  const job = JOBS.get(id);
  if (!job) return { id, statut: 'ECHEC', progression: 0, traitees: 0, total: 0, compteRendu: null, message: 'Tâche introuvable.' };
  const ratio = Math.min(1, (Date.now() - job.started) / job.duration);
  if (ratio >= 1 && !job.summary) job.summary = finish(job);
  return {
    id, statut: job.summary ? 'TERMINEE' : 'EN_COURS', progression: Math.round(ratio * 100),
    traitees: Math.round(ratio * job.total), total: job.total, compteRendu: job.summary,
  };
}

export function mockCancel(importId: number): void {
  const removed = mockUndoImport(importId);
  pushAudit({ action: 'SUPPRESSION', entite: 'RAPPORT', origine: 'IMPORT', libelle: `Annulation de l’import n° ${importId}`, entiteId: null, lignes: removed, motif: 'Import annulé dans les 24 heures' });
}
