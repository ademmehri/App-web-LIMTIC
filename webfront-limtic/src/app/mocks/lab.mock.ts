/**
 * Présentation fictive du laboratoire (développement uniquement, `environment.useMocks`).
 * Textes neutres à remplacer dans l'administration : aucun fait sur le laboratoire n'est inventé
 * (pas de date, de prix ni de réalisation) et aucun témoignage n'est fourni.
 * Photos : images du hero (crédits dans src/assets/images/hero/CREDITS.md).
 */
import { LabPresentation } from '../models/lab.model';

const photo = (name: string, alt: string) => ({ url: `assets/images/hero/${name}-1280.webp`, alt });
const RESEAU = photo('hero-1-reseau', 'Câbles réseau raccordés à une baie de serveurs');
const BINAIRE = photo('hero-2-binaire', 'Code binaire affiché sur un écran');
const IA = photo('hero-3-ia', 'Illustration abstraite de réseau de neurones');
const DONNEES = photo('hero-4-donnees', 'Visualisation de données à l’écran');

const points = (section: string) => [1, 2, 3, 4].map(n => `Point clé ${n} de la ${section} (à saisir)`);

let state: LabPresentation = {
  introduction: 'Phrase d’introduction du laboratoire à saisir dans l’administration : elle présente en trois ou quatre lignes '
    + 'le LIMTIC, ses domaines de recherche et sa place au sein de l’Institut Supérieur d’Informatique.',
  sections: {
    mission: {
      titre: 'Notre mission',
      texte: 'Texte de la mission à saisir dans l’administration. Ce paragraphe décrit en quelques phrases la raison d’être du '
        + 'laboratoire et ce qu’il apporte à ses partenaires et à ses étudiants.',
      points: points('mission'),
      photos: [RESEAU, DONNEES],
    },
    vision: {
      titre: 'Notre vision',
      texte: 'Texte de la vision à saisir dans l’administration : les orientations du laboratoire pour les années à venir.',
      points: points('vision'),
      photos: [IA, BINAIRE],
    },
    histoire: {
      titre: 'Notre histoire',
      texte: 'Texte de l’histoire à saisir dans l’administration. Les dates clés ci-dessous sont des exemples de mise en page.',
      points: [],
      photos: [DONNEES, RESEAU],
    },
  },
  dates: [
    { annee: 2000, libelle: 'Exemple de date clé, à saisir dans l’administration' },
    { annee: 2010, libelle: 'Exemple de date clé, à saisir dans l’administration' },
    { annee: 2020, libelle: 'Exemple de date clé, à saisir dans l’administration' },
  ],
  sousTitreFonctionnement: 'Sous-titre à saisir dans l’administration : une phrase sur l’organisation du travail au laboratoire.',
  video: null,
  photoFonctionnement: BINAIRE,
  fonctionnement: [
    { icone: 'layers', titre: 'Axes de recherche', texte: 'Texte à saisir dans l’administration.' },
    { icone: 'cap', titre: 'Encadrement doctoral', texte: 'Texte à saisir dans l’administration.' },
    { icone: 'users', titre: 'Collaborations', texte: 'Texte à saisir dans l’administration.' },
    { icone: 'award', titre: 'Valorisation', texte: 'Texte à saisir dans l’administration.' },
  ],
  temoignages: [],
};

export function mockPresentation(): LabPresentation {
  return { ...structuredClone(state), temoignages: state.temoignages.filter(t => t.accord) };
}

export function mockAdminPresentation(): LabPresentation {
  return structuredClone(state);
}

export function mockSavePresentation(p: LabPresentation): LabPresentation {
  state = structuredClone({ ...p, temoignages: p.temoignages.map((t, i) => ({ ...t, id: t.id > 0 ? t.id : Date.now() + i })) });
  return structuredClone(state);
}
