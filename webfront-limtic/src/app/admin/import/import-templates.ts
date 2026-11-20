import { ImportTarget, ImportType } from '../../models/import.model';
import { TARGETS, importableFields } from '../core/entity-fields';
import { downloadBlob, toCsv } from '../ui/csv';
import { buildWorkbook } from './import-parse';

/** Colonnes du modèle : intitulés du site, « * » pour les champs obligatoires, puis une ligne d'exemple. */
export function templateRows(target: ImportTarget): string[][] {
  const fields = importableFields(target).filter(f => f.key !== 'nomComplet');
  return [fields.map(f => (f.required ? `${f.label} *` : f.label)), fields.map(f => f.example)];
}

const README = [
  ['Rapport d’activité 2025 : modèle d’import'],
  [''],
  ['Une feuille par type de données. Gardez le nom des feuilles et la première ligne (intitulés des colonnes).'],
  ['Remplacez la ligne d’exemple par vos données, une ligne par fiche.'],
  ['Les colonnes marquées * sont obligatoires. Une feuille vide est ignorée.'],
  ['Dates : JJ/MM/AAAA. Plusieurs noms dans une cellule : séparez-les par « | ».'],
  ['CIN : 8 chiffres. Il n’est jamais affiché en clair sur le site.'],
];

export async function downloadTemplate(type: ImportType): Promise<void> {
  if (type !== 'rapport') {
    const [header, example] = templateRows(type);
    downloadBlob(toCsv(header, [example]), `modele-import-${type}.csv`);
    return;
  }
  const sheets = [
    { name: 'Lisez-moi', rows: README },
    ...Object.values(TARGETS).map(t => ({ name: t.label, rows: templateRows(t.key) })),
  ];
  downloadBlob(await buildWorkbook(sheets), 'modele-rapport-activite-2025.xlsx');
}
