import { NewsDraft } from '../../models/news.model';
import { articleText } from '../../news/news-rich-text';
import { LEAD_MAX, TITLE_MAX } from '../../news/news-utils';

export type NewsField = 'titre' | 'slug' | 'categorie' | 'chapeau' | 'contenu' | 'imageAlt' | 'datePublication';

/** Ordre des champs dans le formulaire : le premier en erreur reçoit le focus. */
export const FIELD_ORDER: NewsField[] = ['titre', 'slug', 'categorie', 'chapeau', 'contenu', 'imageAlt', 'datePublication'];

/**
 * Erreurs du formulaire. Un brouillon n'exige qu'un titre ; la publication exige tous les champs
 * obligatoires. `rich` : champs absents de l'ancien modèle (slug, chapeau, image) ignorés sinon.
 */
export function newsErrors(d: NewsDraft, opts: { rich: boolean; publish: boolean; now?: Date }): Partial<Record<NewsField, string>> {
  const e: Partial<Record<NewsField, string>> = {};
  const title = d.titre.trim();
  if (!title) e.titre = 'Indiquez le titre de l’actualité.';
  else if (title.length > TITLE_MAX) e.titre = `Le titre dépasse ${TITLE_MAX} caractères.`;

  if (opts.rich && d.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug)) {
    e.slug = 'Lettres minuscules sans accent, chiffres et tirets uniquement.';
  }
  if (opts.rich && d.chapeau.trim().length > LEAD_MAX) e.chapeau = `Le chapeau dépasse ${LEAD_MAX} caractères.`;
  if (opts.rich && d.image && !d.image.alt.trim()) e.imageAlt = 'Décrivez l’image pour les personnes qui ne la voient pas.';

  if (!opts.publish) return e;

  if (!d.categorie) e.categorie = 'Choisissez une catégorie.';
  if (opts.rich && !d.chapeau.trim()) e.chapeau = 'Rédigez le chapeau, affiché sur les cartes.';
  if (!articleText(d.contenu)) e.contenu = 'Rédigez le contenu de l’actualité.';
  if (d.statut === 'PROGRAMMEE') {
    const at = d.datePublication ? new Date(d.datePublication) : null;
    if (!at || isNaN(at.getTime())) e.datePublication = 'Choisissez la date et l’heure de publication.';
    else if (at <= (opts.now ?? new Date())) e.datePublication = 'La date de publication doit être dans le futur.';
  }
  return e;
}
