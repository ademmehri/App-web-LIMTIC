/**
 * Projets fictifs (développement uniquement, `environment.useMocks`).
 * Les textes sont des exemples de mise en page : les fiches réelles viennent de l'administration.
 */
import {
  Deliverable, DeliverablePatch, DeliverableStatus, ProjectMember, ProjectPartner, ProjectQuery, ResearchProject, WorkPackage,
} from '../models/project.model';
import { homeSelection, normalizeProject, publicView, queryProjects, relatedOf, statsOf } from '../projects/project-utils';
import { AXES, PEOPLE, mockAllPublications } from './researchers.mock';
import { mockList as mockStudents } from './students.mock';

const researcher = (slug: string, role: string | null = null): ProjectMember => {
  const p = PEOPLE.find(x => x.slug === slug)!;
  return { slug, prenom: p.prenom, nom: p.nom, photoUrl: null, role, type: 'CHERCHEUR' };
};
const doctorant = (index: number, role: string | null = null): ProjectMember => {
  const s = mockStudents('doctorants')[index];
  return { slug: s?.slug ?? null, prenom: s?.prenom ?? 'Doctorant', nom: s?.nom ?? '', photoUrl: s?.photoUrl ?? null, role, type: 'DOCTORANT' };
};
const partner = (etablissement: string, pays: string, codePays: string, role: ProjectPartner['role'] = 'PARTENAIRE'): ProjectPartner =>
  ({ etablissement, pays, codePays, logoUrl: null, role });

let seq = 100;
const d = (titre: string, echeance: string, statut: DeliverableStatus, avancement: number | null, resp: ProjectMember | null,
  pub = true, extra: Partial<Deliverable> = {}): Deliverable => ({
  id: ++seq, titre, echeance, statut, avancement, public: pub,
  responsable: resp ? { prenom: resp.prenom, nom: resp.nom, photoUrl: resp.photoUrl } : null,
  piecesJointes: 0, commentaires: 0, ...extra,
});
const wp = (id: number, code: string, titre: string, debut: string, fin: string, avancement: number | null, livrables: Deliverable[]): WorkPackage =>
  ({ id, code, titre, debut, fin, avancement, livrables });

const pubs = mockAllPublications();
const LH = researcher('leila-haddad', 'Coordinatrice scientifique');
const NC = researcher('nadia-chaabane', 'Responsable du lot 2');
const HT = researcher('hichem-trabelsi', 'Responsable du lot 3');
const AG = researcher('amira-gharbi', 'Modélisation');
const WJ = researcher('walid-jlassi', 'Architecture des données');
const SF = researcher('sonia-ferchichi', 'Analyse des données');
const RS = researcher('rim-saidi', 'Vision par ordinateur');
const YA = researcher('yassine-ammari', 'Apprentissage profond');
const OM = researcher('olfa-mejri', 'Ontologies');

const DESCRIPTION = (sujet: string) =>
  `<p>${sujet}</p><p>Le projet associe les équipes du LIMTIC à des partenaires académiques et socio-économiques. `
  + `Il combine collecte de données de terrain, conception de modèles et validation en conditions réelles, avec une `
  + `attention particulière à la reproductibilité des résultats et au partage des jeux de données.</p>`;

const STATE: ResearchProject[] = [
  normalizeProject({
    id: 3, slug: 'saphira', acronyme: 'SAPHIRA', featured: true,
    titre: 'Aide à la décision pour une irrigation de précision dans les exploitations méditerranéennes',
    description: DESCRIPTION('SAPHIRA développe des outils d’aide à la décision pour piloter l’irrigation à partir de capteurs au sol, d’images satellitaires et de modèles prédictifs, afin de réduire la consommation d’eau sans perte de rendement.'),
    dateDebut: '2024-06-01', dateFin: '2027-06-01', type: 'INTERNATIONAL', programme: 'PRIMA', referenceConvention: 'PRIMA-S2-2023-0417',
    projectUrl: 'https://example.org/saphira', coordinateur: { ...LH, role: 'Responsable scientifique pour le LIMTIC' },
    membres: [NC, HT, SF, doctorant(0, 'Thèse sur la prévision des besoins en eau'), doctorant(1, 'Traitement des images satellitaires')],
    participantsExternes: [
      { nom: 'Giulia Romano', etablissement: 'Università di Bologna', role: 'Coordinatrice du consortium' },
      { nom: 'Javier Ortega', etablissement: 'Universidad de Córdoba', role: 'Responsable du lot 4' },
      { nom: 'Mona El-Sayed', etablissement: 'Cairo University', role: 'Expérimentations de terrain' },
    ],
    partenaires: [
      partner('Università di Bologna', 'Italie', 'IT', 'COORDINATEUR'), partner('Universidad de Córdoba', 'Espagne', 'ES'),
      partner('Cairo University', 'Égypte', 'EG'), partner('Agricultural University of Athens', 'Grèce', 'GR'),
      partner('INRAE', 'France', 'FR'), partner('Institut agronomique et vétérinaire Hassan II', 'Maroc', 'MA'),
      partner('ISI, Université de Tunis El Manar', 'Tunisie', 'TN'),
    ],
    axes: [AXES.ia, AXES.data], motsCles: ['Agriculture de précision', 'Télédétection', 'Séries temporelles', 'IoT'],
    objectifs: [
      'Constituer un jeu de données ouvert couplant mesures de capteurs, météo et images satellitaires sur cinq sites pilotes.',
      'Concevoir des modèles de prévision des besoins en eau à l’échelle de la parcelle.',
      'Livrer un outil d’aide à la décision utilisable par les agriculteurs et les conseillers agricoles.',
      'Évaluer les économies d’eau obtenues sur deux saisons d’irrigation.',
    ],
    lots: [
      wp(31, 'WP1', 'Coordination et gestion du projet', '2024-06-01', '2027-06-01', 85, [
        d('Plan de gestion des données', '2024-12-01', 'TERMINE', 100, LH),
        d('Rapport intermédiaire', '2025-12-15', 'TERMINE', 100, LH, true, { piecesJointes: 3, commentaires: 2 }),
        d('Rapport final', '2027-05-15', 'A_FAIRE', null, LH),
      ]),
      wp(32, 'WP2', 'Collecte et préparation des données', '2024-09-01', '2025-12-31', 100, [
        d('Déploiement des capteurs sur les sites pilotes', '2025-03-31', 'TERMINE', 100, NC, true, { piecesJointes: 5, commentaires: 4 }),
        d('Jeu de données consolidé (version 1)', '2025-12-01', 'TERMINE', 100, SF, true, { piecesJointes: 2 }),
      ]),
      wp(33, 'WP3', 'Modèles de prévision des besoins en eau', '2025-03-01', '2026-12-31', 60, [
        d('Rapport d’analyse des modèles existants', '2026-03-25', 'TERMINE', 100, HT, true, { piecesJointes: 1, commentaires: 3 }),
        d('Prototype de modèle de prévision', '2026-10-30', 'EN_REVUE', 80, AG, true, { commentaires: 5 }),
        d('Évaluation croisée sur les cinq sites', '2026-11-10', 'EN_COURS', 35, HT, false, { piecesJointes: 1 }),
      ]),
      wp(34, 'WP4', 'Outil d’aide à la décision', '2026-01-01', '2027-03-31', 25, [
        d('Maquettes de l’interface', '2026-06-30', 'TERMINE', 100, WJ, false, { piecesJointes: 4 }),
        d('Version pilote de l’outil', '2027-01-15', 'EN_COURS', 30, WJ),
        d('Guide d’utilisation', '2027-03-15', 'A_FAIRE', null, null, false),
      ]),
      wp(35, 'WP5', 'Diffusion et valorisation', '2024-06-01', '2027-06-01', 40, [
        d('Site web du projet', '2024-10-01', 'TERMINE', 100, SF),
        d('Atelier avec les agriculteurs', '2026-12-05', 'A_FAIRE', null, NC, true, { commentaires: 1 }),
      ]),
    ],
    publications: [pubs[0], pubs[3], pubs[6]].filter(Boolean),
  }),
  normalizeProject({
    id: 4, slug: 'si-pf2-ai', acronyme: 'SI(PF)2-AI', featured: true,
    titre: 'Emballages alimentaires intelligents et suivi de la fraîcheur par intelligence artificielle',
    description: DESCRIPTION('Le projet étudie des emballages équipés d’indicateurs colorimétriques et des modèles de vision embarquée capables d’estimer la fraîcheur des produits tout au long de la chaîne logistique.'),
    dateDebut: '2025-01-01', dateFin: '2027-12-31', type: 'BILATERAL', programme: 'Coopération tuniso-coréenne', referenceConvention: 'TN-KR-2024-12',
    coordinateur: { ...HT, role: 'Coordinateur pour la partie tunisienne' }, membres: [RS, YA, doctorant(2, 'Vision embarquée')],
    participantsExternes: [{ nom: 'Min-jun Park', etablissement: 'Pusan National University', role: 'Coordinateur pour la partie coréenne' }],
    partenaires: [partner('Pusan National University', 'Corée du Sud', 'KR', 'COORDINATEUR'), partner('ISI, Université de Tunis El Manar', 'Tunisie', 'TN')],
    axes: [AXES.img, AXES.ia], motsCles: ['Emballages intelligents', 'Vision embarquée', 'Sécurité alimentaire'],
    objectifs: [
      'Concevoir un protocole d’acquisition d’images d’indicateurs de fraîcheur.',
      'Entraîner des modèles légers exécutables sur téléphone.',
      'Valider la chaîne complète avec un industriel de l’agroalimentaire.',
    ],
    lots: [
      wp(41, 'WP1', 'Acquisition et annotation', '2025-01-01', '2025-12-31', 100, [
        d('Protocole d’acquisition', '2025-04-30', 'TERMINE', 100, RS),
        d('Corpus annoté', '2025-12-15', 'TERMINE', 100, RS, true, { piecesJointes: 2 }),
      ]),
      wp(42, 'WP2', 'Modèles de vision embarquée', '2025-09-01', '2027-03-31', 45, [
        d('Étude comparative des architectures légères', '2026-05-31', 'TERMINE', 100, YA),
        d('Modèle embarqué (version bêta)', '2026-12-20', 'EN_COURS', 40, YA, true, { commentaires: 2 }),
      ]),
      wp(43, 'WP3', 'Validation industrielle', '2027-01-01', '2027-12-31', null, [
        d('Plan d’expérimentation', '2027-02-28', 'A_FAIRE', null, HT),
      ]),
    ],
    publications: [pubs[4]].filter(Boolean),
  }),
  normalizeProject({
    id: 1, slug: 'explica', acronyme: 'EXPLICA', titre: 'Explicabilité des modèles prédictifs pour la décision clinique',
    description: DESCRIPTION('EXPLICA évalue des méthodes d’explication des modèles prédictifs utilisés en aide au diagnostic, avec des cliniciens associés à chaque étape.'),
    dateDebut: '2023-09-01', dateFin: '2027-08-31', type: 'BILATERAL', programme: 'Programme de coopération bilatérale',
    coordinateur: { ...LH, role: 'Coordinatrice' }, membres: [AG, SF], partenaires: [partner('Université de Lille', 'France', 'FR', 'COORDINATEUR')],
    axes: [AXES.ia], motsCles: ['Apprentissage explicable', 'Santé', 'Équité algorithmique'],
    objectifs: ['Comparer les méthodes d’explication sur des données cliniques réelles.', 'Proposer un protocole d’évaluation avec les cliniciens.'],
    publications: [pubs[1]].filter(Boolean),
  }),
  normalizeProject({
    id: 5, slug: 'olea-vision', acronyme: 'OLEA-VISION', titre: 'Tri automatique des olives par vision par ordinateur',
    description: DESCRIPTION('Partenariat avec une huilerie pour automatiser le tri des olives selon leur maturité et leurs défauts visibles.'),
    dateDebut: '2025-03-01', dateFin: '2026-09-30', type: 'INDUSTRIEL', programme: 'Valorisation de la recherche (MESRS)',
    coordinateur: { ...RS, role: 'Responsable du projet' }, membres: [YA], partenaires: [partner('Huilerie partenaire (Sfax)', 'Tunisie', 'TN')],
    axes: [AXES.img], motsCles: ['Vision industrielle', 'Agroalimentaire'],
  }),
  normalizeProject({
    id: 6, slug: 'kg-sante', acronyme: 'KG-SANTÉ', titre: 'Graphes de connaissances pour l’interopérabilité des données de santé',
    description: DESCRIPTION('Construction d’un graphe de connaissances reliant référentiels médicaux et dossiers hospitaliers anonymisés.'),
    dateDebut: '2027-01-01', dateFin: '2029-12-31', type: 'NATIONAL', programme: 'Projets de recherche fédérés (PRF)',
    coordinateur: { ...NC, role: 'Coordinatrice' }, membres: [OM], axes: [AXES.kg, AXES.data], motsCles: ['Graphes de connaissances', 'Interopérabilité'],
  }),
  normalizeProject({
    id: 7, slug: 'medwater-data', acronyme: 'MEDWATER-DATA', titre: 'Formation aux sciences des données pour la gestion de l’eau',
    description: DESCRIPTION('Projet de renforcement des capacités : modules de formation et plateforme pédagogique partagée entre universités du pourtour méditerranéen.'),
    dateDebut: '2022-11-01', dateFin: '2025-10-31', type: 'INTERNATIONAL', programme: 'Erasmus+ (renforcement des capacités)',
    coordinateur: { ...SF, role: 'Responsable pour le LIMTIC' }, membres: [WJ],
    partenaires: [partner('Universidade de Coimbra', 'Portugal', 'PT', 'COORDINATEUR'), partner('Université d’Avignon', 'France', 'FR'), partner('Université de Béjaïa', 'Algérie', 'DZ')],
    axes: [AXES.data], motsCles: ['Formation', 'Gestion de l’eau'],
  }),
  normalizeProject({
    id: 2, slug: 'plateforme-donnees-limtic', titre: 'Plateforme de données de recherche du LIMTIC',
    description: '<p>Mise en place d’un entrepôt de données de recherche partagé entre les équipes du laboratoire.</p>',
    dateDebut: '2019-01-01', dateFin: '2021-12-31', type: 'NATIONAL', programme: 'Projet interne',
    coordinateur: { ...LH, role: 'Responsable' }, membres: [WJ], axes: [AXES.data], motsCles: ['Données de recherche'],
  }),
  normalizeProject({
    id: 8, slug: 'desinformation-arabe-dialectal-8', titre: 'Détection de la désinformation en arabe dialectal',
    description: 'Fiche créée avec les seuls champs actuels du serveur : titre, description, dates et mots-clés.',
    dateDebut: '2024-02-01', dateFin: null, motsCles: ['TAL', 'Arabe dialectal'],
  }),
  normalizeProject({
    id: 9, slug: 'si-archi', acronyme: 'SI-ARCHI', titre: 'Architecture du système d’information du laboratoire',
    description: '<p>Projet interne de refonte des outils numériques du laboratoire.</p>', visibilite: 'INTERNE',
    dateDebut: '2025-10-01', dateFin: '2026-12-31', type: 'NATIONAL', programme: 'Projet interne', suspendu: true,
    coordinateur: researcher('mehdi-bouaziz', 'Responsable'), axes: [AXES.si],
  }),
];

const clone = <T>(x: T): T => structuredClone(x);
const find = (slug: string) => STATE.find(p => p.slug === slug || String(p.id) === slug.split('-').pop());

export function mockList(q: ProjectQuery) {
  return queryProjects(STATE.map(p => ({ ...publicView(p), publications: [] })), q);
}

export function mockGet(slug: string): ResearchProject {
  const p = find(slug);
  if (!p || p.visibilite !== 'PUBLIC' || p.archive) throw new Error('404');
  return clone(publicView(p));
}

export function mockRelated(slug: string): ResearchProject[] {
  const p = find(slug);
  return p ? clone(relatedOf(STATE, p)) : [];
}

export function mockFeatured(): ResearchProject[] {
  return clone(homeSelection(STATE));
}

export function mockStats() {
  return statsOf(STATE);
}

// ── Administration ────────────────────────────────────────────────────
export function mockAdminList(): ResearchProject[] {
  return clone(STATE.filter(p => !p.archive));
}

export function mockAdminGet(id: number): ResearchProject {
  const p = STATE.find(x => x.id === id);
  if (!p) throw new Error('404');
  return clone(p);
}

export function mockSave(p: ResearchProject): ResearchProject {
  const saved = clone({ ...p, id: p.id || Math.max(...STATE.map(x => x.id)) + 1 });
  saved.publications = pubs.filter(x => saved.publicationIds.includes(x.id));
  saved.lots = saved.lots.map(l => ({ ...l, id: l.id > 0 ? l.id : ++seq, livrables: l.livrables.map(x => ({ ...x, id: x.id > 0 ? x.id : ++seq })) }));
  const i = STATE.findIndex(x => x.id === saved.id);
  if (i >= 0) STATE[i] = saved; else STATE.unshift(saved);
  return clone(saved);
}

export function mockDelete(id: number): void {
  const i = STATE.findIndex(x => x.id === id);
  if (i >= 0) STATE.splice(i, 1);
}

export function mockPatchDeliverable(projectId: number, id: number, patch: DeliverablePatch): Deliverable {
  const item = STATE.find(p => p.id === projectId)?.lots.flatMap(l => l.livrables).find(x => x.id === id);
  if (!item) throw new Error('404');
  Object.assign(item, patch);
  return clone(item);
}

export function mockSaveDeliverable(projectId: number, lotId: number, item: Deliverable): Deliverable {
  const p = STATE.find(x => x.id === projectId);
  const lot = p?.lots.find(l => l.id === lotId);
  if (!p || !lot) throw new Error('404');
  for (const l of p.lots) l.livrables = l.livrables.filter(x => x.id !== item.id);
  const saved = { ...item, id: item.id > 0 ? item.id : ++seq };
  lot.livrables.push(saved);
  return clone(saved);
}

export function mockDeleteDeliverable(projectId: number, id: number): void {
  const p = STATE.find(x => x.id === projectId);
  p?.lots.forEach(l => (l.livrables = l.livrables.filter(x => x.id !== id)));
}
