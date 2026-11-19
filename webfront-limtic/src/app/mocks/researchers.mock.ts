/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé par ResearcherService seulement si `environment.useMocks` est vrai
 * (environment.development.ts). Les personnes, publications, liens et chiffres
 * ci-dessous sont inventés pour tester l'interface : ils ne doivent jamais
 * être publiés. Aucune photo : les avatars utilisent les initiales.
 */
import {
  CoAuthor, GradeCode, PublicationRanking, PublicationType, ResearchAxis, ResearcherProfile,
  ResearcherProject, ResearcherPublication, ResearcherStatus, ResearcherSummary, Supervision,
} from '../models/researcher.model';

export const AXES = {
  ia:   { slug: 'intelligence-artificielle', nom: 'Intelligence artificielle et apprentissage' },
  data: { slug: 'science-des-donnees',       nom: 'Science des données' },
  si:   { slug: 'systemes-information',      nom: 'Modélisation des systèmes d’information' },
  kg:   { slug: 'ingenierie-connaissances',  nom: 'Ingénierie des connaissances' },
  img:  { slug: 'vision-image',              nom: 'Traitement d’images et vision' },
} satisfies Record<string, ResearchAxis>;

const ISI = 'ISI, Université de Tunis El Manar';
const FST = 'FST, Université de Tunis El Manar';

interface Seed {
  prenom: string; nom: string; grade: GradeCode; statut?: ResearcherStatus;
  etab?: string; axes: ResearchAxis[]; links?: ('gs' | 'orcid' | 'rg' | 'in')[];
  bureau?: string; bio?: string;
}

const SEEDS: Seed[] = [
  { prenom: 'Leïla', nom: 'Haddad', grade: 'PR', axes: [AXES.ia, AXES.data], links: ['gs', 'orcid', 'rg', 'in'],
    bureau: 'Bureau B-214',
    bio: 'Professeure en informatique, elle dirige l’équipe Apprentissage et données du LIMTIC. '
      + 'Ses travaux portent sur l’apprentissage automatique explicable et ses applications '
      + 'aux données de santé. Elle a coordonné plusieurs projets de coopération avec des universités '
      + 'européennes et encadre des thèses sur la fiabilité des modèles prédictifs, la '
      + 'quantification de l’incertitude et l’équité algorithmique.' },
  { prenom: 'Karim', nom: 'Mansouri', grade: 'PR', statut: 'EMERITE', axes: [AXES.si], links: ['gs'] },
  { prenom: 'Nadia', nom: 'Chaabane', grade: 'MC', axes: [AXES.data, AXES.kg], links: ['gs', 'orcid'],
    bureau: 'Bureau B-209',
    bio: 'Maître de conférences, elle travaille sur la fouille de graphes de connaissances et '
      + 'l’intégration de sources de données hétérogènes.' },
  { prenom: 'Hichem', nom: 'Trabelsi', grade: 'MC', axes: [AXES.img, AXES.ia], links: ['gs', 'rg'] },
  { prenom: 'Olfa', nom: 'Mejri', grade: 'MC', etab: FST, axes: [AXES.kg], links: ['orcid'] },
  { prenom: 'Amira', nom: 'Gharbi', grade: 'MA', axes: [AXES.ia], links: ['gs', 'orcid', 'in'] },
  { prenom: 'Walid', nom: 'Jlassi', grade: 'MA', axes: [AXES.si, AXES.data], links: ['rg'] },
  { prenom: 'Sonia', nom: 'Ferchichi', grade: 'MA', axes: [AXES.data], links: ['gs'] },
  { prenom: 'Rim', nom: 'Saïdi', grade: 'MA', axes: [AXES.img], links: [] },
  { prenom: 'Mehdi', nom: 'Bouaziz', grade: 'MT', axes: [AXES.si], links: ['in'] },
  { prenom: 'Inès', nom: 'Khelifi', grade: 'TE', axes: [AXES.data], links: [] },
  { prenom: 'Yassine', nom: 'Ammari', grade: 'AS', axes: [AXES.ia, AXES.img], links: ['orcid'] },
  { prenom: 'Bilel', nom: 'Hamdi', grade: 'AS', axes: [AXES.kg], links: [] },
  { prenom: 'Fethi', nom: 'Zouari', grade: 'PR', statut: 'RETRAITE', axes: [AXES.si, AXES.kg], links: [] },
];

export function slugify(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const PEOPLE = SEEDS.map(s => ({ ...s, slug: slugify(`${s.prenom} ${s.nom}`) }));
const BY_SLUG = new Map(PEOPLE.map(p => [p.slug, p]));

function links(p: (typeof PEOPLE)[number]) {
  const has = (k: 'gs' | 'orcid' | 'rg' | 'in') => p.links?.includes(k);
  return {
    googleScholar: has('gs') ? 'https://scholar.google.com/' : null,
    orcid: has('orcid') ? 'https://orcid.org/' : null,
    researchGate: has('rg') ? 'https://www.researchgate.net/' : null,
    linkedin: has('in') ? 'https://www.linkedin.com/' : null,
    email: `${p.slug.replace('-', '.')}@example.org`,
  };
}

/* ── Publications ─────────────────────────────────────────────────── */
type Ext = [string, string];
const SJR = (niveau: 'Q1' | 'Q2' | 'Q3' | 'Q4'): PublicationRanking => ({ systeme: 'SJR', niveau });
const CORE = (niveau: 'A*' | 'A' | 'B' | 'C'): PublicationRanking => ({ systeme: 'CORE', niveau });

const P: [number, string, PublicationType, string, PublicationRanking | null, string,
  (string | Ext)[], string[], boolean, boolean][] = [
  [1, '2025-03-14', 'REVUE', 'Expert Systems with Applications', SJR('Q1'),
    'Explications contrefactuelles robustes pour les modèles de prédiction du risque clinique',
    ['amira-gharbi', 'leila-haddad', ['Marc', 'Delorme']], ['Apprentissage explicable', 'Santé', 'Contrefactuels', 'Fiabilité', 'Données tabulaires'], true, true],
  [2, '2025-01-20', 'CONFERENCE_INTERNATIONALE', 'ECML PKDD 2025', CORE('A'),
    'Quantification de l’incertitude par ensembles profonds sur des séries temporelles médicales',
    ['leila-haddad', 'yassine-ammari'], ['Incertitude', 'Séries temporelles'], true, false],
  [3, '2024-11-05', 'REVUE', 'Knowledge-Based Systems', SJR('Q1'),
    'Alignement de graphes de connaissances par apprentissage de représentations contrastives',
    ['nadia-chaabane', 'leila-haddad', 'bilel-hamdi'], ['Graphes de connaissances', 'Alignement', 'Représentations'], true, true],
  [4, '2024-07-02', 'CONFERENCE_INTERNATIONALE', 'IJCNN 2024', CORE('B'),
    'Équité des classifieurs sous changement de distribution : une étude empirique',
    ['amira-gharbi', 'leila-haddad', ['Sofia', 'Rinaldi'], ['Paul', 'Meyer'], ['Lena', 'Hoffmann'], ['Tomás', 'Ruiz']],
    ['Équité', 'Décalage de distribution'], true, false],
  [5, '2024-03-18', 'REVUE', 'Applied Intelligence', SJR('Q2'),
    'Sélection de variables stable pour des données de santé de grande dimension',
    ['leila-haddad', 'sonia-ferchichi'], ['Sélection de variables', 'Grande dimension'], true, false],
  [6, '2023-10-09', 'CHAPITRE', 'Springer, Lecture Notes in Networks and Systems', null,
    'Apprentissage automatique explicable : panorama et enjeux pour la décision médicale',
    ['leila-haddad'], ['Apprentissage explicable', 'Décision médicale'], false, false],
  [7, '2023-06-21', 'CONFERENCE_INTERNATIONALE', 'KES 2023', CORE('B'),
    'Détection d’anomalies dans les flux de capteurs par auto-encodeurs variationnels',
    ['yassine-ammari', 'leila-haddad', 'hichem-trabelsi'], ['Détection d’anomalies', 'Auto-encodeurs'], true, false],
  [8, '2023-02-01', 'REVUE', 'Data & Knowledge Engineering', SJR('Q2'),
    'Un cadre d’intégration sémantique pour des entrepôts de données hospitaliers',
    ['nadia-chaabane', 'walid-jlassi', 'leila-haddad'], ['Intégration de données', 'Ontologies', 'Entrepôts de données'], true, true],
  [9, '2022-09-12', 'CONFERENCE_INTERNATIONALE', 'ICONIP 2022', CORE('B'),
    'Réseaux de neurones bayésiens pour la prédiction de la réadmission hospitalière',
    ['leila-haddad', ['Hana', 'Kobayashi']], ['Réseaux bayésiens', 'Santé'], false, false],
  [10, '2022-04-27', 'CONFERENCE_NATIONALE', 'Journées francophones Extraction et Gestion des Connaissances (EGC 2022)', null,
    'Visualisation interactive des explications locales de modèles d’ensemble',
    ['sonia-ferchichi', 'leila-haddad'], ['Visualisation', 'Explications locales'], true, false],
  [11, '2021-12-03', 'REVUE', 'Neural Computing and Applications', SJR('Q1'),
    'Apprentissage semi-supervisé pour la classification de comptes rendus médicaux en arabe',
    ['leila-haddad', 'amira-gharbi', 'nadia-chaabane'], ['Semi-supervisé', 'Traitement automatique des langues', 'Arabe'], true, true],
  [12, '2021-05-14', 'CONFERENCE_INTERNATIONALE', 'AICCSA 2021', CORE('C'),
    'Prédiction de l’abandon scolaire à partir de traces d’apprentissage en ligne',
    ['sonia-ferchichi', 'leila-haddad', 'ines-khelifi'], ['Fouille de données éducatives'], false, false],
  [13, '2020-10-30', 'REVUE', 'International Journal of Data Science and Analytics', SJR('Q3'),
    'Comparaison de méthodes d’imputation pour des dossiers médicaux incomplets',
    ['leila-haddad', 'sonia-ferchichi'], ['Imputation', 'Données manquantes'], true, false],
  [14, '2019-06-11', 'RAPPORT', 'LIMTIC, rapport technique', null,
    'Feuille de route pour une plateforme de données de recherche au LIMTIC',
    ['leila-haddad', 'karim-mansouri', 'walid-jlassi'], ['Données de recherche'], false, false],
  [15, '2018-03-05', 'REVUE', 'Revue d’Intelligence Artificielle', SJR('Q4'),
    'Arbres de décision flous pour l’aide au diagnostic',
    ['leila-haddad', 'karim-mansouri'], ['Logique floue', 'Arbres de décision'], false, false],
  [16, '2024-05-22', 'REVUE', 'Information Systems Frontiers', SJR('Q1'),
    'Modélisation conceptuelle guidée par les ontologies pour les systèmes d’information de santé',
    ['walid-jlassi', 'nadia-chaabane', 'mehdi-bouaziz'], ['Modélisation conceptuelle', 'Ontologies'], true, true],
  [17, '2023-09-15', 'CONFERENCE_INTERNATIONALE', 'ICIP 2023', CORE('B'),
    'Segmentation d’images histologiques par transformeurs hiérarchiques',
    ['hichem-trabelsi', 'rim-saidi', 'yassine-ammari'], ['Segmentation', 'Transformeurs', 'Histologie'], true, false],
  [18, '2022-11-08', 'REVUE', 'Semantic Web', SJR('Q2'),
    'Raisonnement incrémental sur des ontologies évolutives',
    ['olfa-mejri', 'nadia-chaabane'], ['Raisonnement', 'Ontologies'], false, true],
];

const PUBLICATIONS: ResearcherPublication[] = P.map(
  ([id, date, type, venue, classement, titre, authors, motsCles, hasDoi, hasPdf]) => ({
    id, date, type, venue, classement, titre, motsCles,
    doi: hasDoi ? `10.0000/limtic.exemple.${id}` : null,
    pdfUrl: hasPdf ? '/assets/exemple.pdf' : null,
    auteurs: authors.map(a => {
      if (Array.isArray(a)) return { prenom: a[0], nom: a[1], slug: null, photoUrl: null };
      const p = BY_SLUG.get(a)!;
      return { prenom: p.prenom, nom: p.nom, slug: p.slug, photoUrl: null };
    }),
  }),
);

const pubsOf = (slug: string) => PUBLICATIONS.filter(p => p.auteurs.some(a => a.slug === slug));

/** Toutes les publications fictives (pages des axes). */
export function mockAllPublications(): ResearcherPublication[] {
  return PUBLICATIONS;
}

/* ── Encadrements & projets ───────────────────────────────────────── */
const person = (slug: string) => {
  const p = BY_SLUG.get(slug)!;
  return { prenom: p.prenom, nom: p.nom, photoUrl: null, slug };
};
let studentId = 100;
const student = (prenom: string, nom: string, slug: string | null = null) =>
  ({ id: ++studentId, prenom, nom, photoUrl: null, slug });

const SUPERVISIONS: Record<string, Supervision[]> = {
  'leila-haddad': [
    { id: 1, etudiant: student('Amira', 'Gharbi', 'amira-gharbi'), type: 'THESE', role: 'DIRECTEUR', coEncadrants: [],
      sujet: 'Apprentissage semi-supervisé pour le traitement de comptes rendus médicaux rédigés en arabe',
      dateInscription: '2017-10-16', anneePremiereInscription: 2017, statut: 'SOUTENU',
      dateSoutenance: '2021-12-18', mention: 'Très honorable', nbPublications: 3 },
    { id: 2, etudiant: student('Yassine', 'Ammari', 'yassine-ammari'), type: 'THESE', role: 'DIRECTEUR',
      coEncadrants: [person('hichem-trabelsi')],
      sujet: 'Quantification de l’incertitude des modèles profonds appliqués aux séries temporelles médicales',
      dateInscription: '2022-10-03', anneePremiereInscription: 2022, statut: 'EN_COURS',
      anneeSoutenancePrevue: 2026, avancement: 80, nbPublications: 2 },
    { id: 3, etudiant: student('Sarra', 'Belhadj'), type: 'THESE', role: 'CO_ENCADRANT',
      coEncadrants: [person('karim-mansouri')],
      sujet: 'Équité algorithmique des classifieurs sous décalage de distribution',
      dateInscription: '2023-11-06', anneePremiereInscription: 2023, statut: 'EN_COURS', nbPublications: 1 },
    { id: 4, etudiant: student('Omar', 'Khemiri'), ficheSlug: 'omar-khemiri', type: 'THESE', role: 'DIRECTEUR',
      coEncadrants: [],
      sujet: 'Quantification de l’incertitude dans les réseaux de neurones profonds appliqués au diagnostic',
      dateInscription: '2021-11-02', anneePremiereInscription: 2021, statut: 'SOUTENU',
      dateSoutenance: '2025-06-12', mention: 'Très honorable', nbPublications: 2 },
    { id: 5, etudiant: student('Asma', 'Belhaj'), ficheSlug: 'asma-belhaj', type: 'THESE', role: 'DIRECTEUR',
      coEncadrants: [person('amira-gharbi')],
      sujet: 'Apprentissage fédéré respectueux de la vie privée pour l’analyse de dossiers médicaux répartis',
      dateInscription: '2022-10-14', anneePremiereInscription: 2022, statut: 'EN_COURS',
      anneeSoutenancePrevue: 2027, nbPublications: 3 },
    { id: 6, etudiant: student('Hela', 'Jemai'), type: 'THESE', role: 'CO_ENCADRANT',
      coEncadrants: [person('fethi-zouari')],
      sujet: 'Modélisation des connaissances pour l’aide à la décision dans les parcours de soins',
      dateInscription: '2020-10-05', anneePremiereInscription: 2020, statut: 'EN_COURS', nbPublications: 2 },
    { id: 7, etudiant: student('Karim', 'Dridi'), type: 'THESE', role: 'DIRECTEUR', coEncadrants: [],
      sujet: 'Fouille de traces d’apprentissage en ligne',
      dateInscription: '2019-10-14', anneePremiereInscription: 2019, statut: 'ABANDONNE' },
    { id: 8, etudiant: student('Khouloud', 'Abidi'), ficheSlug: 'khouloud-abidi', type: 'MASTERE', role: 'DIRECTEUR',
      coEncadrants: [],
      sujet: 'Prévision de la demande énergétique par modèles hybrides',
      dateInscription: '2024-10-07', anneePremiereInscription: 2024, statut: 'SOUTENU',
      dateSoutenance: '2025-07-10', mention: 'Très bien' },
    { id: 9, etudiant: student('Inès', 'Mabrouk'), type: 'MASTERE', role: 'DIRECTEUR', coEncadrants: [],
      sujet: 'Détection d’anomalies dans des flux de capteurs hospitaliers',
      dateInscription: '2025-10-01', anneePremiereInscription: 2025, statut: 'EN_COURS' },
    { id: 10, etudiant: student('Rania', 'Toumi'), type: 'MASTERE', role: 'CO_ENCADRANT',
      coEncadrants: [person('amira-gharbi')],
      sujet: 'Classification de textes médicaux courts par apprentissage auto-supervisé',
      dateInscription: '2025-10-01', anneePremiereInscription: 2025, statut: 'EN_COURS' },
    { id: 11, etudiant: student('Firas', 'Guesmi'), type: 'MASTERE', role: 'DIRECTEUR', coEncadrants: [],
      sujet: 'Prédiction de l’abandon scolaire à partir de traces numériques',
      dateInscription: '2022-09-26', anneePremiereInscription: 2022, statut: 'SOUTENU',
      dateSoutenance: '2023-07-05', mention: 'Bien' },
    { id: 12, etudiant: student('Malek', 'Saadi'), type: 'MASTERE', role: 'DIRECTEUR',
      coEncadrants: [person('sonia-ferchichi')],
      sujet: 'Imputation de données manquantes dans des dossiers patients longitudinaux',
      dateInscription: '2024-10-07', anneePremiereInscription: 2024, statut: 'EN_COURS', avancement: 90 },
    { id: 13, etudiant: student('Wassim', 'Ferjani'), type: 'THESE', role: 'DIRECTEUR',
      coEncadrants: [person('sonia-ferchichi')],
      sujet: 'Sélection de variables stable pour des données de santé de grande dimension',
      dateInscription: '2018-10-15', anneePremiereInscription: 2018, statut: 'SOUTENU',
      dateSoutenance: '2022-11-30', mention: 'Très honorable', nbPublications: 2 },
  ],
};

const PROJECTS: Record<string, ResearcherProject[]> = {
  'leila-haddad': [
    { id: 1, titre: 'Explicabilité des modèles prédictifs pour la décision clinique', acronyme: 'EXPLICA',
      financement: 'Programme de coopération bilatérale', anneeDebut: 2023, anneeFin: null, role: 'COORDINATEUR' },
    { id: 2, titre: 'Plateforme de données de recherche du LIMTIC', acronyme: null,
      financement: 'Projet interne', anneeDebut: 2019, anneeFin: 2021, role: 'RESPONSABLE' },
  ],
};

/* ── API simulée ──────────────────────────────────────────────────── */
function summary(p: (typeof PEOPLE)[number]): ResearcherSummary {
  return {
    slug: p.slug, prenom: p.prenom, nom: p.nom, grade: p.grade, statut: p.statut ?? 'ACTIF',
    etablissement: p.etab ?? ISI, photoUrl: null, axes: p.axes, liens: links(p),
    nbPublications: pubsOf(p.slug).length,
  };
}

export function mockResearchers(): ResearcherSummary[] {
  return PEOPLE.map(summary);
}

export function mockProfile(slug: string): ResearcherProfile {
  const p = BY_SLUG.get(slug);
  if (!p) throw new Error('404');
  return {
    ...summary(p),
    biographie: p.bio ?? null,
    bureau: p.bureau ?? null,
    stats: {
      publications: pubsOf(slug).length,
      doctorantsEncadres: SUPERVISIONS[slug]?.filter(s => s.type === 'THESE' && s.statut !== 'ABANDONNE').length ?? null,
      projets: PROJECTS[slug]?.length ?? null,
    },
  };
}

export function mockPublications(slug: string): ResearcherPublication[] {
  return pubsOf(slug);
}

export function mockSupervisions(slug: string): Supervision[] {
  return SUPERVISIONS[slug] ?? [];
}

export function mockProjects(slug: string): ResearcherProject[] {
  return PROJECTS[slug] ?? [];
}

export function mockCoAuthors(slug: string): CoAuthor[] {
  const counts = new Map<string, number>();
  for (const pub of pubsOf(slug)) {
    for (const a of pub.auteurs) {
      if (a.slug && a.slug !== slug) counts.set(a.slug, (counts.get(a.slug) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([s, n]) => {
      const p = BY_SLUG.get(s)!;
      return { slug: s, prenom: p.prenom, nom: p.nom, grade: p.grade, photoUrl: null, publicationsCommunes: n };
    });
}
