import { ResearchProject } from '../../models/project.model';
import { normalizeProject, slugify } from '../../projects/project-utils';

export type ProjectField =
  | 'titre' | 'acronyme' | 'slug' | 'type' | 'programme' | 'budget' | 'projectUrl' | 'dateDebut' | 'dateFin' | 'coordinateur' | 'axes'
  | 'description' | 'imageUrl' | 'lots';

/** Sections du formulaire complet (navigation et compteur d'erreurs). */
export const SECTIONS: { key: string; label: string; fields: ProjectField[] }[] = [
  { key: 'identite', label: 'Identité', fields: ['titre', 'acronyme', 'slug', 'type', 'programme', 'budget', 'projectUrl'] },
  { key: 'periode', label: 'Période', fields: ['dateDebut', 'dateFin'] },
  { key: 'equipe', label: 'Équipe', fields: ['coordinateur'] },
  { key: 'partenaires', label: 'Partenaires', fields: [] },
  { key: 'contenu', label: 'Contenu', fields: ['description', 'imageUrl', 'axes'] },
  { key: 'lots', label: 'Lots de travail', fields: ['lots'] },
  { key: 'publication', label: 'Publication', fields: [] },
];

const URL_RE = /^https?:\/\/\S+$/i;

/**
 * Erreurs de saisie. Intitulé, coordinateur, type, financeur, dates et axe alimentent le
 * rapport d'activité (formulaire F17) : obligatoires dès que le serveur enregistre ces champs (`rich`).
 */
export function projectErrors(p: ResearchProject, rich: boolean): Partial<Record<ProjectField, string>> {
  const e: Partial<Record<ProjectField, string>> = {};
  if (!p.titre.trim()) e.titre = 'Indiquez l’intitulé du projet.';
  else if (p.titre.length > 200) e.titre = 'L’intitulé dépasse 200 caractères.';
  if (p.acronyme && p.acronyme.length > 24) e.acronyme = 'L’acronyme dépasse 24 caractères.';
  if (rich && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) e.slug = 'Lettres minuscules, chiffres et tirets uniquement.';
  if (p.budget != null && (!Number.isFinite(p.budget) || p.budget < 0)) e.budget = 'Montant positif attendu (en dinars).';
  if (p.projectUrl && !URL_RE.test(p.projectUrl)) e.projectUrl = 'Adresse complète attendue (https://…).';
  if (p.imageUrl && !p.imageUrl.startsWith('blob:') && !URL_RE.test(p.imageUrl) && !p.imageUrl.startsWith('assets/')) e.imageUrl = 'Adresse complète attendue (https://…).';
  if (!p.dateDebut) e.dateDebut = 'Indiquez la date de début.';
  if (rich && !p.dateFin) e.dateFin = 'Indiquez la date de fin prévue.';
  if (p.dateDebut && p.dateFin && p.dateFin <= p.dateDebut) e.dateFin = 'La date de fin doit suivre la date de début.';
  if (!p.description.replace(/<[^>]*>/g, '').trim()) e.description = 'Rédigez une description, même courte.';
  if (rich) {
    if (!p.type) e.type = 'Choisissez le type de projet.';
    if (!p.programme?.trim() && !p.financeur?.trim()) e.programme = 'Indiquez le programme ou le financeur.';
    if (!p.coordinateur) e.coordinateur = 'Choisissez le coordinateur au LIMTIC.';
    if (!p.axes.length) e.axes = 'Rattachez le projet à au moins un axe.';
  }
  const badLot = p.lots.find(l => !l.titre.trim() || (l.debut && l.fin && l.fin < l.debut)
    || (l.avancement !== null && (l.avancement < 0 || l.avancement > 100)) || l.livrables.some(d => !d.titre.trim()));
  if (badLot) e.lots = `Lot « ${badLot.titre || 'sans titre'} » : intitulé, dates, avancement (0 à 100) ou livrable à compléter.`;
  return e;
}

export function blankProject(): ResearchProject {
  return normalizeProject({ id: 0, titre: '', dateDebut: '', slug: '' });
}

/** Slug proposé à partir de l'acronyme, sinon du titre. */
export function suggestedSlug(p: Pick<ResearchProject, 'acronyme' | 'titre'>): string {
  return slugify(p.acronyme || p.titre).slice(0, 80);
}
