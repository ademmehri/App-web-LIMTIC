/**
 * JEU DE DONNÉES FICTIF — développement uniquement (environment.useMocks).
 * Le mot du directeur et la citation sont des textes de remplacement
 * neutres, à saisir dans l'administration : aucun propos n'est attribué
 * à une personne réelle. Pas de photo, de portrait ni de signature.
 */
import { LabDirector, LabDirectorUpdate } from '../models/director.model';
import { mockProfile } from './researchers.mock';

let store: Omit<LabDirector, 'chercheur'> & { slug: string } = {
  slug: 'leila-haddad',
  fonction: 'Directrice du laboratoire',
  titreMot: 'Titre du mot du directeur, à saisir dans l’administration',
  motHtml:
    '<p>Texte du mot du directeur à saisir dans l’administration. Ce paragraphe de remplacement '
    + 'montre la mise en page d’une lettre : une largeur de ligne confortable, un interlignage aéré '
    + 'et des paragraphes courts.</p>'
    + '<p>Le texte définitif présentera le laboratoire, ses équipes et ses orientations. Il peut contenir '
    + 'du <strong>gras</strong>, de l’<em>italique</em>, des listes et des liens.</p>'
    + '<ul><li>Premier point mis en avant.</li><li>Deuxième point mis en avant.</li></ul>'
    + '<p>Paragraphe de conclusion à remplacer par le texte fourni par la direction du laboratoire.</p>',
  titreCitation: 'Notre vision',
  citation: 'Citation à saisir dans l’administration : une phrase courte, de deux à quatre lignes, '
    + 'qui résume la vision du laboratoire.',
  signatureUrl: null,
  portraitUrl: null,
  telephone: null,
  parcours: [
    { id: 1, intitule: 'Directrice du laboratoire LIMTIC', etablissement: 'Institut Supérieur d’Informatique',
      dateDebut: '2015-09', dateFin: null,
      description: 'Intitulé et description fictifs, à remplacer par le parcours réel.',
      chiffres: [] },
    { id: 2, intitule: 'Responsable du mastère de recherche', etablissement: 'Institut Supérieur d’Informatique',
      dateDebut: '2011-09', dateFin: '2015-08',
      description: 'Entrée fictive de démonstration.', chiffres: [] },
    { id: 3, intitule: 'Maîtresse de conférences', etablissement: 'Institut Supérieur d’Informatique',
      dateDebut: '2008-09', dateFin: '2015-08', description: null, chiffres: [] },
  ],
};

export function mockDirector(): LabDirector {
  const { slug, ...rest } = store;
  return { ...rest, chercheur: mockProfile(slug) };
}

export function mockSaveDirector(update: LabDirectorUpdate): LabDirector {
  store = {
    ...store,
    slug: update.chercheurSlug,
    fonction: update.fonction,
    titreMot: update.titreMot,
    motHtml: update.motHtml,
    titreCitation: update.titreCitation,
    citation: update.citation,
    telephone: update.telephone,
    signatureUrl: update.supprimerSignature ? null : store.signatureUrl,
    portraitUrl: update.supprimerPortrait ? null : store.portraitUrl,
    parcours: update.parcours.map((p, i) => ({ ...p, id: i + 1 })),
  };
  return mockDirector();
}
