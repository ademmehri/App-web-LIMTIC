/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé par AxisService seulement si `environment.useMocks` est vrai
 * (environment.development.ts). Les textes sont neutres et provisoires : ils
 * décrivent des axes types et doivent être remplacés par ceux du laboratoire.
 * Membres et compteurs sont calculés à partir des autres jeux fictifs.
 * Aucune photo d'axe n'est fournie (emplacements vides) ; seules les photos
 * libres de droits du hero, déjà présentes dans le projet, servent à tester la galerie.
 */
import { ResearcherSummary } from '../models/researcher.model';
import { Student } from '../models/student.model';
import {
  AxesOverview, AxisDetail, AxisLead, AxisNews, AxisProject, AxisPublication, AxisSummary, AxisTheme, AxisUpdate,
} from '../models/axis.model';
import { Partner, PARTNERS } from '../data/partners';
import { AXES, mockAllPublications, mockResearchers } from './researchers.mock';
import { mockList } from './students.mock';

interface Seed {
  id: number;
  acronyme: string;
  description: string;
  presentation: string;
  phraseForte?: { texte: string; motsEnValeur: string[] };
  responsables: string[];
  themes: [string, string, string[]][];
  projets: [string, string | null, string, string | null][];
  partenaires: string[];
  galerie?: boolean;
}

const SEEDS: Record<string, Seed> = {
  [AXES.ia.slug]: {
    id: 1,
    acronyme: 'IAA',
    description: 'Méthodes d’apprentissage automatique fiables, explicables et sobres, appliquées à la santé et aux services publics.',
    presentation: '<p>L’axe étudie la conception de modèles d’apprentissage dont le comportement peut être expliqué, '
      + 'vérifié et maîtrisé. Les travaux portent sur la quantification de l’incertitude, l’équité des décisions '
      + 'automatisées et l’apprentissage à partir de données réparties.</p>'
      + '<p>Les recherches sont conduites avec des partenaires hospitaliers et universitaires, sur des jeux de données '
      + 'réels et des plateformes expérimentales partagées par le laboratoire.</p>',
    phraseForte: {
      texte: 'Des modèles d’apprentissage dignes de confiance, utiles aux décisions qui comptent.',
      motsEnValeur: ['dignes de confiance'],
    },
    responsables: ['leila-haddad'],
    themes: [
      ['Apprentissage explicable', 'Méthodes d’explication des prédictions et évaluation de leur fidélité.', ['Explicabilité', 'Contrefactuels']],
      ['Incertitude et fiabilité', 'Quantification de l’incertitude et calibration des modèles profonds.', ['Incertitude', 'Calibration']],
      ['Apprentissage réparti', 'Apprentissage fédéré et respect de la vie privée.', ['Apprentissage fédéré', 'Confidentialité']],
    ],
    projets: [
      ['Plateforme d’apprentissage fédéré pour la santé', 'FEDSANTE', '2023-01-01', null],
      ['Explicabilité des modèles de risque clinique', 'XRISK', '2021-03-01', '2024-02-28'],
      ['Modèles de langage pour l’arabe dialectal', null, '2024-09-01', null],
      ['Équité des systèmes de décision automatisée', 'EQUIDEC', '2020-01-01', '2022-12-31'],
    ],
    partenaires: ['Université de Tunis El Manar', 'Jeju National University'],
    galerie: true,
  },
  [AXES.data.slug]: {
    id: 2,
    acronyme: 'SD',
    description: 'Intégration, qualité et analyse de données massives et hétérogènes, des sources brutes à la décision.',
    presentation: '<p>L’axe traite l’ensemble de la chaîne de valeur des données : collecte, intégration de sources '
      + 'hétérogènes, contrôle de la qualité, fouille et visualisation.</p>'
      + '<p>Les applications concernent notamment la santé, l’énergie et la gestion des données de recherche.</p>',
    responsables: ['nadia-chaabane', 'sonia-ferchichi'],
    themes: [
      ['Qualité des données', 'Détection et correction des erreurs, données manquantes.', ['Qualité', 'Imputation']],
      ['Fouille de graphes', 'Analyse de graphes de données et de connaissances.', ['Graphes', 'Fouille']],
    ],
    projets: [
      ['Entrepôt de données de recherche ouvert', 'OPENLAB', '2022-06-01', null],
      ['Tableaux de bord de qualité des données', null, '2021-01-01', '2023-06-30'],
    ],
    partenaires: ['Institut Supérieur d\'Informatique (ISI)'],
  },
  [AXES.si.slug]: {
    id: 3,
    acronyme: 'MSI',
    description: 'Modélisation conceptuelle, ingénierie dirigée par les modèles et évolution des systèmes d’information.',
    presentation: '<p>L’axe s’intéresse aux méthodes de conception et d’évolution des systèmes d’information, '
      + 'de l’expression des exigences à l’architecture logicielle.</p>',
    phraseForte: {
      texte: 'Concevoir des systèmes d’information qui évoluent avec les organisations.',
      motsEnValeur: ['évoluent avec les organisations'],
    },
    responsables: ['walid-jlassi'],
    themes: [
      ['Ingénierie dirigée par les modèles', 'Transformation et vérification de modèles.', ['IDM', 'Transformation']],
      ['Fouille de processus', 'Découverte et amélioration des processus métier.', ['Processus', 'BPMN']],
    ],
    projets: [['Migration de systèmes patrimoniaux', 'MIGRA', '2022-01-01', null]],
    partenaires: [],
  },
  [AXES.kg.slug]: {
    id: 4,
    acronyme: 'IC',
    description: 'Représentation des connaissances, ontologies et raisonnement pour l’aide à la décision.',
    presentation: '<p>L’axe développe des modèles de représentation des connaissances et des méthodes de raisonnement '
      + 'appliqués à des domaines spécialisés : droit, santé, enseignement.</p>',
    responsables: ['olfa-mejri'],
    themes: [
      ['Ontologies', 'Construction, alignement et évolution d’ontologies.', ['Ontologies', 'Alignement']],
      ['Graphes de connaissances', 'Complétion et interrogation de graphes de connaissances.', ['Graphes de connaissances', 'SPARQL']],
    ],
    projets: [],
    partenaires: [],
  },
  [AXES.img.slug]: {
    id: 5,
    acronyme: 'TIV',
    description: 'Analyse d’images et de vidéos : imagerie médicale, vision embarquée et reconnaissance de formes.',
    presentation: '<p>L’axe conçoit des méthodes d’analyse d’images fixes et animées, de la segmentation à la '
      + 'reconnaissance, avec une attention particulière aux contraintes de calcul embarqué.</p>',
    responsables: ['hichem-trabelsi'],
    themes: [
      ['Imagerie médicale', 'Segmentation et aide au diagnostic.', ['Segmentation', 'Histologie']],
      ['Vision embarquée', 'Modèles légers pour capteurs et drones.', ['Vision embarquée', 'Modèles légers']],
      ['Documents anciens', 'Restauration et reconnaissance d’écriture.', ['Écriture manuscrite', 'Restauration']],
    ],
    projets: [
      ['Vision embarquée pour l’agriculture de précision', 'AGRIVIS', '2024-01-01', null],
      ['Numérisation de manuscrits anciens', null, '2019-09-01', '2022-08-31'],
    ],
    partenaires: ['Incheon National University'],
  },
};

const GALLERY_PHOTOS = [
  ['assets/images/hero/hero-1-reseau-1920.webp', 'Baie de serveurs du laboratoire dans la pénombre', 'Plateforme de calcul'],
  ['assets/images/hero/hero-4-donnees-1920.webp', 'Poste de travail informatique éclairé dans une salle sombre', 'Salle d’expérimentation'],
  ['assets/images/hero/hero-3-ia-1920.webp', 'Traits de lumière verte formant une courbe sur fond noir', 'Visualisation de données'],
];

const researchers = () => mockResearchers().filter(r => r.statut === 'ACTIF');
const inAxis = (slug: string) => (r: ResearcherSummary) => r.axes.some(a => a.slug === slug);

function lead(r: ResearcherSummary): AxisLead {
  return { slug: r.slug, prenom: r.prenom, nom: r.nom, grade: r.grade, photoUrl: r.photoUrl };
}

function publicationsOf(slug: string): AxisPublication[] {
  const members = new Set(researchers().filter(inAxis(slug)).map(r => r.slug));
  const seed = SEEDS[slug];
  return mockAllPublications()
    .filter(p => p.auteurs.some(a => a.slug && members.has(a.slug)))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((p, i) => {
      const theme = seed.themes.find(t => t[2].some(k => p.motsCles.includes(k))) ?? seed.themes[i % seed.themes.length];
      return {
        ...p,
        resume: `Résumé fictif : ${p.titre.charAt(0).toLowerCase()}${p.titre.slice(1)}. Les auteurs présentent la méthode, `
          + 'le protocole d’évaluation et les résultats obtenus sur des jeux de données de référence.',
        sousTheme: slugOf(theme[0]),
        imageUrl: null,
      };
    });
}

function slugOf(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function students(type: 'doctorants' | 'masteriens', slug: string): Student[] {
  return mockList(type).filter(s => s.axe?.slug === slug && s.statut === 'EN_COURS');
}

function summary(slug: string): AxisSummary {
  const seed = SEEDS[slug];
  const axis = Object.values(AXES).find(a => a.slug === slug)!;
  const members = researchers().filter(inAxis(slug));
  return {
    id: seed.id,
    slug,
    nom: axis.nom,
    acronyme: seed.acronyme,
    description: seed.description,
    imagePrincipale: null,
    imageSecondaire: null,
    responsables: members.filter(r => seed.responsables.includes(r.slug)).map(lead),
    compteurs: {
      chercheurs: members.length,
      doctorants: students('doctorants', slug).length,
      masteriens: students('masteriens', slug).length,
      publications: publicationsOf(slug).length,
      projets: seed.projets.length,
    },
  };
}

export function mockAxes(): AxesOverview {
  const axes = Object.keys(SEEDS).map(summary);
  return {
    axes,
    totaux: {
      chercheurs: researchers().length,
      doctorants: mockList('doctorants').filter(s => s.statut === 'EN_COURS').length,
      publications: mockAllPublications().length,
    },
  };
}

export function mockAxis(slug: string): AxisDetail {
  const seed = SEEDS[slug];
  if (!seed) throw new Error('404');
  const pubs = publicationsOf(slug);
  const people = [
    ...researchers().filter(inAxis(slug)),
    ...students('doctorants', slug),
    ...students('masteriens', slug),
  ];
  const themes: AxisTheme[] = seed.themes.map(([intitule, description, motsCles], i) => ({
    id: seed.id * 10 + i, slug: slugOf(intitule), intitule, description, motsCles, ordre: i + 1,
    nbPublications: pubs.filter(p => p.sousTheme === slugOf(intitule)).length,
  }));
  return {
    ...summary(slug),
    presentation: seed.presentation,
    phraseForte: seed.phraseForte ?? null,
    sousThemes: themes,
    galerie: seed.galerie
      ? GALLERY_PHOTOS.map(([url, alt, titre], i) => ({
        id: i + 1, url, alt, titre, annee: 2024 - i, legende: 'Légende fictive à remplacer par l’équipe.', ordre: i + 1,
      }))
      : [],
    apercuMembres: people.map(p => ({ prenom: p.prenom, nom: p.nom, photoUrl: p.photoUrl })),
  };
}

export function mockMembers(slug: string, type: 'chercheurs' | 'doctorants' | 'masteriens'): (ResearcherSummary | Student)[] {
  if (type === 'chercheurs') return researchers().filter(inAxis(slug));
  return students(type, slug);
}

export function mockAxisPublications(slug: string): AxisPublication[] {
  if (!SEEDS[slug]) return [];
  return publicationsOf(slug);
}

export function mockAxisProjects(slug: string): AxisProject[] {
  return (SEEDS[slug]?.projets ?? []).map(([titre, acronyme, dateDebut, dateFin], i) => ({
    id: SEEDS[slug].id * 100 + i, titre, acronyme, imageUrl: null, dateDebut, dateFin,
    statut: dateFin ? 'TERMINE' : 'EN_COURS',
  }));
}

export function mockAxisNews(slug: string): AxisNews[] {
  if (!SEEDS[slug]) return [];
  const name = Object.values(AXES).find(a => a.slug === slug)!.nom.toLowerCase();
  return [
    { id: 1, date: '2026-10-14', titre: 'Séminaire de rentrée de l’axe', imageUrl: null, url: null,
      extrait: `Présentation des travaux en cours en ${name} et accueil des nouveaux doctorants. Texte fictif.` },
    { id: 2, date: '2026-06-03', titre: 'Journée doctorale', imageUrl: null, url: null,
      extrait: 'Les doctorants de l’axe présentent l’avancement de leurs thèses devant le comité de suivi. Texte fictif.' },
    { id: 3, date: '2026-03-21', titre: 'Atelier avec les partenaires', imageUrl: null, url: null,
      extrait: 'Une journée d’échanges avec les équipes partenaires autour des projets communs. Texte fictif.' },
  ];
}

export function mockAxisPartners(slug: string): Partner[] {
  const names = SEEDS[slug]?.partenaires ?? [];
  return PARTNERS.filter(p => names.includes(p.name));
}

export function mockSaveAxis(slug: string, update: AxisUpdate): AxisDetail {
  const seed = SEEDS[slug];
  if (!seed) throw new Error('404');
  Object.assign(seed, {
    acronyme: update.acronyme ?? '',
    description: update.description,
    presentation: update.presentation,
    phraseForte: update.phraseForte ?? undefined,
    responsables: update.responsables,
    themes: update.sousThemes.map(t => [t.intitule, t.description, t.motsCles]),
  });
  return mockAxis(slug);
}
