/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé seulement si `environment.useMocks` est vrai (environment.development.ts).
 * Cadres équivalents assistant inventés, en attendant GET|POST|PUT|DELETE /api/admin/cadres.
 */
import { Cadre, CadreInput } from '../models/cadre.model';
import { AXES } from './researchers.mock';

const ISI = 'ISI, Université de Tunis El Manar';
const AXIS_LIST = Object.values(AXES);

let nextId = 7;
const STORE: Cadre[] = [
  { id: 1, prenom: 'Sami', nom: 'Gharbi', email: 's.gharbi@isi.utm.tn', cin: '08451236', photoUrl: null, grade: 'Ingénieur principal', etablissement: ISI, axe: AXES.data, dateRecrutement: '2019-09-02', statut: 'ACTIF' },
  { id: 2, prenom: 'Rim', nom: 'Jaziri', email: 'r.jaziri@isi.utm.tn', cin: '09712458', photoUrl: null, grade: 'Ingénieur des travaux', etablissement: ISI, axe: AXES.ia, dateRecrutement: '2021-02-15', statut: 'ACTIF' },
  { id: 3, prenom: 'Walid', nom: 'Mansouri', email: null, cin: '07329841', photoUrl: null, grade: 'Technicien supérieur', etablissement: ISI, axe: null, dateRecrutement: '2016-10-01', statut: 'ACTIF' },
  { id: 4, prenom: 'Ines', nom: 'Belhadj', email: 'i.belhadj@isi.utm.tn', cin: null, photoUrl: null, grade: 'Analyste', etablissement: ISI, axe: AXES.si, dateRecrutement: '2023-01-09', statut: 'ACTIF' },
  { id: 5, prenom: 'Karim', nom: 'Toumi', email: 'k.toumi@isi.utm.tn', cin: '06125478', photoUrl: null, grade: 'Ingénieur en chef', etablissement: ISI, axe: AXES.img, dateRecrutement: '2012-09-15', statut: 'ARCHIVE' },
  { id: 6, prenom: 'Nadia', nom: 'Chaabane', email: 'n.chaabane@isi.utm.tn', cin: '09984512', photoUrl: null, grade: 'Ingénieur des travaux', etablissement: ISI, axe: AXES.kg, dateRecrutement: '2024-03-04', statut: 'ACTIF' },
];

function apply(target: Cadre, input: CadreInput): Cadre {
  return Object.assign(target, {
    nom: input.nom, prenom: input.prenom, email: input.email, cin: input.cin, grade: input.grade,
    etablissement: input.etablissement, axe: AXIS_LIST.find(a => a.slug === input.axe) ?? null,
    dateRecrutement: input.dateRecrutement, statut: input.statut,
  });
}

export function mockCadres(): Cadre[] {
  return STORE.map(c => ({ ...c }));
}

export function mockCreateCadre(input: CadreInput): Cadre {
  const created = apply({ id: nextId++, photoUrl: null } as Cadre, input);
  STORE.unshift(created);
  return { ...created };
}

export function mockUpdateCadre(id: number, input: CadreInput): Cadre {
  const c = STORE.find(x => x.id === id);
  if (!c) throw new Error(`Cadre ${id} introuvable`);
  return { ...apply(c, input) };
}

export function mockDeleteCadre(id: number): void {
  const i = STORE.findIndex(x => x.id === id);
  if (i >= 0) STORE.splice(i, 1);
}
