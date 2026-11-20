import { ImportIssue, ImportRequest, ImportTarget, ImportVerification } from '../../models/import.model';
import { FieldDef, importableFields } from '../core/entity-fields';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PERSON_TYPES: ImportTarget[] = ['chercheurs', 'doctorants', 'masteriens', 'cadres'];

const required = (f: FieldDef, assoc: Record<string, string>) => !!f.required && !(f.unless && assoc[f.unless]);

function fieldIssue(f: FieldDef, v: string): string | null {
  switch (f.kind) {
    case 'email': return EMAIL.test(v) ? null : 'E-mail invalide : vérifiez la présence de « @ » et du nom de domaine (ex. nom@isi.utm.tn).';
    case 'cin': return /^\d{8}$/.test(v) ? null : 'CIN invalide : 8 chiffres attendus, sans espace ni lettre.';
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(v) ? null : 'Date illisible : vérifiez le format de date choisi à l’étape « Colonnes » (ex. 15/10/2024).';
    case 'number': return /^\d+$/.test(v) ? null : 'Nombre entier attendu (ex. 2).';
    case 'year': {
      const y = Number(v);
      return /^\d{4}$/.test(v) && y >= 1950 && y <= new Date().getFullYear() + 1 ? null : 'Année invalide : 4 chiffres attendus (ex. 2025).';
    }
    case 'url': return /^https?:\/\/\S+$/.test(v) ? null : 'Adresse web invalide : elle doit commencer par https://.';
    case 'enum': return f.options && !(v in f.options) ? `Valeur non reconnue : utilisez ${Object.values(f.options).map(l => `« ${l} »`).join(', ')}.` : null;
    default: return null;
  }
}

/** Clé de rapprochement des doublons dans le fichier. */
function duplicateKeys(type: ImportTarget, v: Record<string, string>): [string, string][] {
  if (PERSON_TYPES.includes(type)) return [['cin', v['cin']], ['email', v['email']]].filter((k): k is [string, string] => !!k[1]);
  if (type === 'publications') return v['doi'] ? [['doi', v['doi'].toLowerCase()]] : [['titre', (v['titre'] ?? '').toLowerCase()]];
  if (type === 'evenements') return [['titre', `${(v['titre'] ?? '').toLowerCase()}|${v['dateDebut'] ?? ''}`]];
  return [['titre', (v['titre'] ?? '').toLowerCase()]];
}

/**
 * Contrôle d'un import : champs obligatoires, formats, doublons dans le fichier, cohérence des dates.
 * Côté navigateur, il sert à l'aperçu ; le serveur refait ces contrôles et ajoute les siens.
 */
export function validateRequest(req: ImportRequest): ImportVerification {
  const issues: ImportIssue[] = [];
  let lues = 0;

  for (const table of req.tableaux) {
    const fields = importableFields(table.type);
    const seen = new Map<string, number>();
    const push = (ligne: number, champ: string, valeur: string, message: string, niveau: ImportIssue['niveau'] = 'ERREUR') =>
      issues.push({ type: table.type, ligne, champ, valeur, niveau, message });

    for (const row of table.lignes) {
      lues++;
      const v = row.valeurs;
      for (const f of fields) {
        const value = v[f.key] ?? '';
        if (!value) {
          if (required(f, table.associations)) push(row.ligne, f.key, '', `Champ obligatoire vide : renseignez « ${f.label} ».`);
          continue;
        }
        const msg = fieldIssue(f, value);
        if (msg) push(row.ligne, f.key, value, msg);
      }

      for (const [field, key] of duplicateKeys(table.type, v)) {
        const id = `${field}:${key}`;
        const first = seen.get(id);
        if (first !== undefined) push(row.ligne, field, v[field] ?? key, `Doublon dans le fichier (lignes ${first} et ${row.ligne}) : gardez une seule de ces lignes.`);
        else seen.set(id, row.ligne);
      }

      if (v['dateSoutenance'] && v['dateInscription'] && v['dateSoutenance'] < v['dateInscription']) {
        push(row.ligne, 'dateSoutenance', v['dateSoutenance'], 'Date de soutenance antérieure à l’inscription : vérifiez les deux dates.');
      }
      if (v['dateFin'] && v['dateDebut'] && v['dateFin'] < v['dateDebut']) {
        push(row.ligne, 'dateFin', v['dateFin'], 'Date de fin antérieure à la date de début.');
      }
      if (PERSON_TYPES.includes(table.type)) {
        if (!v['cin'] && table.associations['cin'] !== undefined) {
          push(row.ligne, 'cin', '', 'CIN absent : un doublon avec une fiche existante ne pourra être repéré que par l’e-mail.', 'AVERTISSEMENT');
        }
        if (!v['email']) push(row.ligne, 'email', '', 'E-mail absent : la personne ne recevra pas d’invitation à compléter sa fiche.', 'AVERTISSEMENT');
      }
      if (v['anneeThese'] && Number(v['anneeThese']) > 6) {
        push(row.ligne, 'anneeThese', v['anneeThese'], 'Année de thèse inhabituelle (au-delà de 6) : vérifiez la date d’inscription.', 'AVERTISSEMENT');
      }
    }
  }
  return summarize(lues, issues);
}

export function summarize(lues: number, issues: ImportIssue[]): ImportVerification {
  const rowKey = (i: ImportIssue) => `${i.type}:${i.ligne}`;
  const errorRows = new Set(issues.filter(i => i.niveau === 'ERREUR').map(rowKey));
  const warnRows = new Set(issues.filter(i => i.niveau === 'AVERTISSEMENT').map(rowKey).filter(k => !errorRows.has(k)));
  return {
    lignesLues: lues,
    pretes: lues - errorRows.size - warnRows.size,
    avertissements: warnRows.size,
    erreurs: errorRows.size,
    problemes: issues.sort((a, b) => a.ligne - b.ligne || (a.niveau === b.niveau ? 0 : a.niveau === 'ERREUR' ? -1 : 1)),
  };
}
