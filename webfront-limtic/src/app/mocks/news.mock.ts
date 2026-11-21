/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé seulement si `environment.useMocks` est vrai (environment.development.ts).
 * Actualités inventées pour tester la mise en page : catégories, axes, statuts et dates placées
 * autour de la date du jour. Seules les photos libres de droits du hero (Unsplash, déjà créditées
 * dans `src/assets/images/hero/CREDITS.md`) servent d'images de couverture ; les autres actualités
 * n'ont pas d'image et affichent l'emplacement sobre prévu.
 */
import {
  NewsAuthor, NewsCategory, NewsDraft, NewsImage, NewsItem, NewsLink, NewsLinkOption, NewsLinkType, NewsPage, NewsQuery, NewsSummary,
} from '../models/news.model';
import {
  effectiveStatus, homeSelection, queryNews, relatedOf, slugify, summaryOf,
} from '../news/news-utils';
import { sanitizeArticle } from '../news/news-rich-text';
import { pushAudit } from './audit.mock';
import { AXES, PEOPLE, mockAllPublications } from './researchers.mock';
import { mockAdminEvents } from './events.mock';
import { mockAdminList as mockProjects } from './projects.mock';

const CATEGORIES: NewsCategory[] = [
  { slug: 'publications', nom: 'Publications' },
  { slug: 'distinctions', nom: 'Distinctions' },
  { slug: 'soutenances', nom: 'Soutenances' },
  { slug: 'projets', nom: 'Projets' },
  { slug: 'partenariats', nom: 'Partenariats' },
  { slug: 'vie-du-laboratoire', nom: 'Vie du laboratoire' },
];
const cat = (slug: string) => CATEGORIES.find(c => c.slug === slug)!;

const author = (slug: string): NewsAuthor => {
  const p = PEOPLE.find(x => x.slug === slug)!;
  return { slug: p.slug, prenom: p.prenom, nom: p.nom, grade: p.grade, photoUrl: null };
};

const PHOTO_CREDIT = 'Photo : Unsplash (voir les crédits du site)';
const photo = (file: string, alt: string, legende: string | null = null): NewsImage =>
  ({ url: `assets/images/hero/${file}-1280.webp`, alt, legende, credit: PHOTO_CREDIT });

const now = Date.now();
const DAY = 86_400_000;
const at = (days: number, hour = 9) => {
  const d = new Date(now + days * DAY);
  d.setUTCHours(hour - 1, 0, 0, 0);
  return d.toISOString();
};

const body = (intro: string, sections: [string, string][], extra = '') =>
  `<p>${intro}</p>${sections.map(([h, p]) => `<h2>${h}</h2>${p}`).join('')}${extra}`;

interface Seed {
  titre: string; chapeau: string; categorie: string; axe: keyof typeof AXES | null; auteur: string;
  jours: number; statut?: NewsItem['statut']; aLaUne?: boolean; image?: NewsImage | null; contenu: string;
  lien?: NewsLink | null; motif?: string;
}

const events = mockAdminEvents();
const eventLink = (type: string): NewsLink | null => {
  const e = events.find(x => x.type === type);
  return e ? { type: 'EVENEMENT', ref: e.slug, titre: e.titre } : null;
};
const pub = mockAllPublications()[0];

const SEEDS: Seed[] = [
  {
    titre: 'Un article sur l’explicabilité des modèles cliniques accepté dans une revue de rang A',
    chapeau: 'Les travaux de l’équipe Apprentissage et données sur l’explication des prédictions de risque seront publiés au printemps, après deux tours de relecture.',
    categorie: 'publications', axe: 'ia', auteur: 'leila-haddad', jours: -2, aLaUne: true,
    image: photo('hero-3-ia', 'Traînées lumineuses vertes formant une courbe sur fond noir', 'Illustration : visualisation abstraite d’un modèle d’apprentissage.'),
    lien: pub ? { type: 'PUBLICATION', ref: String(pub.id), titre: pub.titre } : null,
    contenu: body(
      'L’article présente une méthode pour expliquer, cas par cas, les prédictions d’un modèle de risque clinique, sans dégrader sa précision. Il est le fruit d’une collaboration entre deux doctorantes et l’équipe Apprentissage et données.',
      [
        ['Ce que propose l’article', '<p>La méthode associe à chaque prédiction un petit nombre de variables déterminantes, présentées dans le vocabulaire des cliniciens. Elle a été évaluée avec des praticiens, qui ont jugé la clarté et l’utilité des explications.</p><h3>Trois apports principaux</h3><ol><li><strong>Des explications stables</strong> : deux patients proches reçoivent des explications proches.</li><li><strong>Un coût de calcul maîtrisé</strong>, compatible avec un usage au chevet du patient.</li><li><strong>Un protocole d’évaluation</strong> réutilisable par d’autres équipes.</li></ol>'],
        ['Les prochaines étapes', '<p>L’équipe prépare une expérimentation plus large avec un service hospitalier partenaire et publiera le code source avec l’article.</p><blockquote>Une explication n’est utile que si le médecin peut la discuter avec son patient.</blockquote><p>Les jeux de données de test seront déposés dans un entrepôt ouvert, conformément à la politique de science ouverte du laboratoire.</p>'],
      ],
    ),
  },
  {
    titre: 'Soutenance de thèse : la vision embarquée au service du tri des olives',
    chapeau: 'La thèse, préparée au sein de l’axe Traitement d’images et vision, propose des modèles légers capables de fonctionner sur les machines de tri existantes.',
    categorie: 'soutenances', axe: 'img', auteur: 'hichem-trabelsi', jours: -6,
    image: photo('hero-4-donnees', 'Gros plan sur un ordinateur dans une pièce sombre'),
    lien: eventLink('SOUTENANCE'),
    contenu: body(
      'La soutenance s’est tenue devant un jury réunissant des enseignants-chercheurs de trois universités. Le travail porte sur des réseaux de neurones compacts pour la classification d’images en temps réel.',
      [
        ['Le sujet de la thèse', '<p>Les machines de tri des huileries disposent de peu de puissance de calcul. La thèse montre comment adapter des modèles de vision à ces contraintes, en réduisant leur taille sans perte notable de qualité.</p>'],
        ['Le jury', '<ul><li>Présidente du jury : professeure des universités, ISI</li><li>Rapporteurs : deux enseignants-chercheurs extérieurs au laboratoire</li><li>Directeur de thèse : membre de l’axe Traitement d’images et vision</li></ul>'],
      ],
    ),
  },
  {
    titre: 'Prix de la meilleure communication pour une doctorante du laboratoire',
    chapeau: 'Distinguée lors d’une conférence internationale sur les graphes de connaissances, la communication porte sur l’alignement d’ontologies médicales.',
    categorie: 'distinctions', axe: 'kg', auteur: 'olfa-mejri', jours: -11,
    image: photo('hero-2-binaire', 'Colonnes de code vert lumineux sur fond noir'),
    contenu: body(
      'Le prix récompense la qualité scientifique et la clarté de la présentation. Il encourage le travail de l’équipe Ingénierie des connaissances sur l’interopérabilité des données de santé.',
      [
        ['Une méthode d’alignement explicable', '<p>La communication décrit une méthode qui rapproche les concepts de deux ontologies médicales et justifie chaque correspondance proposée, pour faciliter la validation par des experts.</p>'],
        ['Un travail d’équipe', '<p>Ces résultats s’appuient sur les échanges réguliers du séminaire de l’axe et sur un projet mené avec un partenaire hospitalier.</p>'],
      ],
    ),
  },
  {
    titre: 'Lancement du projet KG-SANTÉ sur l’interopérabilité des données de santé',
    chapeau: 'Le projet réunit le laboratoire et deux partenaires hospitaliers autour de graphes de connaissances partagés.',
    categorie: 'projets', axe: 'kg', auteur: 'nadia-chaabane', jours: -17,
    lien: { type: 'PROJET', ref: 'kg-sante', titre: 'Graphes de connaissances pour l’interopérabilité des données de santé' },
    contenu: body(
      'La réunion de lancement a permis de préciser le calendrier, les lots de travail et les règles de partage des données entre partenaires.',
      [
        ['Les objectifs', '<ol><li>Construire un vocabulaire commun aux systèmes d’information des partenaires.</li><li>Mettre au point des outils de contrôle de la qualité des données.</li><li>Former les équipes hospitalières à leur utilisation.</li></ol>'],
        ['L’organisation', '<p>Le projet s’organise en quatre lots de travail, coordonnés par l’axe Ingénierie des connaissances avec l’appui de l’axe Science des données.</p>'],
      ],
    ),
  },
  {
    titre: 'Une convention de coopération signée avec une université méditerranéenne',
    chapeau: 'La convention prévoit des codirections de thèse, des séjours de recherche et un séminaire commun annuel.',
    categorie: 'partenariats', axe: null, auteur: 'karim-mansouri', jours: -24,
    image: photo('hero-1-reseau', 'Baie d’équipements électroniques dans une salle sombre'),
    contenu: body(
      'La convention formalise une collaboration engagée depuis plusieurs années entre les deux établissements, en particulier sur la science des données et les systèmes d’information.',
      [
        ['Ce que prévoit la convention', '<ul><li>des codirections de thèse et des cotutelles ;</li><li>des séjours de recherche pour les doctorants et les enseignants-chercheurs ;</li><li>un séminaire commun, organisé chaque année dans l’un des deux établissements.</li></ul>'],
      ],
    ),
  },
  {
    titre: 'Journée d’accueil des nouveaux doctorants',
    chapeau: 'Présentation des axes, des ressources du laboratoire et du parcours doctoral : une matinée pour bien commencer la thèse.',
    categorie: 'vie-du-laboratoire', axe: null, auteur: 'walid-jlassi', jours: -33,
    contenu: body(
      'Les nouveaux doctorants ont été accueillis par la direction du laboratoire et les responsables d’axes, avant une visite des locaux et une présentation des outils communs.',
      [
        ['Au programme', '<ol><li>Présentation du laboratoire et de ses axes de recherche.</li><li>Charte des thèses et suivi du parcours doctoral.</li><li>Ressources partagées : serveurs de calcul, bibliothèque, logiciels.</li></ol>'],
        ['Et ensuite', '<p>Chaque doctorant présentera son sujet lors du prochain séminaire des doctorants.</p>'],
      ],
    ),
  },
  {
    titre: 'Deux communications acceptées à une conférence sur les systèmes d’information',
    chapeau: 'Elles portent sur la modélisation des processus métier et sur l’évaluation de la qualité des modèles conceptuels.',
    categorie: 'publications', axe: 'si', auteur: 'mehdi-bouaziz', jours: -41,
    contenu: body(
      'Les deux communications seront présentées par des doctorants de l’axe Modélisation des systèmes d’information.',
      [['Les sujets', '<p>La première propose un langage visuel simplifié pour décrire des processus métier ; la seconde, une grille d’évaluation de la qualité des modèles conceptuels.</p>']],
    ),
  },
  {
    titre: 'Le laboratoire rejoint un réseau régional sur la science des données',
    chapeau: 'Ce réseau facilite le partage de jeux de données, d’outils et de formations entre laboratoires de la région.',
    categorie: 'partenariats', axe: 'data', auteur: 'sonia-ferchichi', jours: -52,
    contenu: body(
      'L’adhésion au réseau ouvre l’accès à des formations communes et à des appels à projets réservés à ses membres.',
      [['Pourquoi ce réseau', '<p>Il répond au besoin de mutualiser les infrastructures et de diffuser les bonnes pratiques de gestion des données de recherche.</p>']],
    ),
  },
  {
    titre: 'Soutenance de mastère : détection d’anomalies dans les réseaux de capteurs',
    chapeau: 'Le mémoire compare plusieurs approches de détection d’anomalies sur des données de capteurs agricoles.',
    categorie: 'soutenances', axe: 'data', auteur: 'ines-khelifi', jours: -63,
    contenu: body(
      'Le mémoire a été préparé dans le cadre d’un projet de l’axe Science des données consacré à l’irrigation de précision.',
      [['Les résultats', '<p>Le travail montre l’intérêt d’approches simples et interprétables lorsque les données d’apprentissage sont rares.</p>']],
    ),
  },
  {
    titre: 'Ouverture d’une salle de calcul partagée pour les doctorants',
    chapeau: 'Des postes équipés de cartes graphiques sont désormais accessibles sur réservation.',
    categorie: 'vie-du-laboratoire', axe: null, auteur: 'yassine-ammari', jours: -78,
    contenu: body(
      'La salle met à disposition des doctorants des postes adaptés à l’apprentissage profond, réservables depuis l’intranet du laboratoire.',
      [['Mode d’emploi', '<ul><li>Réservation par demi-journée ;</li><li>accompagnement lors de la première utilisation ;</li><li>règles d’usage affichées dans la salle.</li></ul>']],
    ),
  },
  {
    titre: 'Projet SAPHIRA : premières campagnes de mesures sur le terrain',
    chapeau: 'Les capteurs ont été installés dans deux exploitations partenaires pour suivre l’humidité des sols tout au long de la saison.',
    categorie: 'projets', axe: 'data', auteur: 'leila-haddad', jours: -95,
    lien: { type: 'PROJET', ref: 'saphira', titre: 'Aide à la décision pour une irrigation de précision dans les exploitations méditerranéennes' },
    contenu: body(
      'Ces campagnes fourniront les données nécessaires à l’entraînement des modèles de prévision des besoins en eau.',
      [['La suite', '<p>Une première analyse des données est prévue à la fin de la saison, avant une seconde campagne au printemps.</p>']],
    ),
  },
  {
    titre: 'Mention spéciale du jury pour un mémoire de mastère en vision par ordinateur',
    chapeau: 'Le mémoire porte sur la segmentation d’images aériennes de parcelles agricoles.',
    categorie: 'distinctions', axe: 'img', auteur: 'rim-saidi', jours: -120,
    contenu: body('Le jury a salué la rigueur expérimentale du travail et la qualité de sa rédaction.', [['Le travail', '<p>Le mémoire compare plusieurs architectures de segmentation et propose une méthode d’annotation plus rapide.</p>']]),
  },
  // ── Administration : brouillons, attente, programmée, rejetée ──
  {
    titre: 'Retour sur l’atelier graphes de connaissances',
    chapeau: 'Synthèse des échanges et supports de l’atelier pratique organisé par l’axe Ingénierie des connaissances.',
    categorie: 'vie-du-laboratoire', axe: 'kg', auteur: 'bilel-hamdi', jours: -1, statut: 'BROUILLON',
    contenu: body('Brouillon en cours de rédaction.', [['Les supports', '<p>À compléter.</p>']]),
  },
  {
    titre: 'Un chapitre d’ouvrage sur l’IA responsable',
    chapeau: 'Le chapitre présente les enjeux d’équité des systèmes de décision automatisée.',
    categorie: 'publications', axe: 'ia', auteur: 'amira-gharbi', jours: -3, statut: 'EN_ATTENTE',
    contenu: body('Le chapitre s’adresse aux étudiants de mastère et aux praticiens.', [['Le contenu', '<p>Il présente les principales définitions de l’équité et leurs limites.</p>']]),
  },
  {
    titre: 'Nouvelle série de séminaires mensuels des axes',
    chapeau: 'Chaque mois, un axe présente ses travaux en cours à l’ensemble du laboratoire.',
    categorie: 'vie-du-laboratoire', axe: null, auteur: 'walid-jlassi', jours: -4, statut: 'EN_ATTENTE',
    contenu: body('Les séminaires sont ouverts aux doctorants et aux mastériens.', [['Le calendrier', '<p>Il sera publié dans l’agenda du laboratoire.</p>']]),
  },
  {
    titre: 'Appel à candidatures pour les bourses de mobilité doctorale',
    chapeau: 'Les doctorants peuvent candidater pour un séjour de recherche dans un laboratoire partenaire.',
    categorie: 'vie-du-laboratoire', axe: null, auteur: 'leila-haddad', jours: 5, statut: 'PROGRAMMEE',
    contenu: body('L’appel sera ouvert pendant un mois.', [['Conditions', '<p>Être inscrit en deuxième ou troisième année de thèse.</p>']]),
  },
  {
    titre: 'Compte rendu de la réunion d’équipe',
    chapeau: 'Notes internes de la réunion mensuelle.',
    categorie: 'vie-du-laboratoire', axe: null, auteur: 'yassine-ammari', jours: -8, statut: 'REJETEE',
    motif: 'Contenu interne : à diffuser par courriel plutôt que sur le site public.',
    contenu: body('Notes internes.', []),
  },
];

let STATE: NewsItem[] = SEEDS.map((s, i) => {
  const contenu = sanitizeArticle(s.contenu);
  const statut = s.statut ?? 'PUBLIEE';
  return {
    id: i + 1,
    slug: slugify(s.titre),
    titre: s.titre,
    chapeau: s.chapeau,
    contenu,
    categorie: cat(s.categorie),
    axe: s.axe ? AXES[s.axe] : null,
    elementLie: s.lien ?? null,
    image: s.image ?? null,
    auteur: author(s.auteur),
    aLaUne: s.aLaUne ?? false,
    statut,
    datePublication: statut === 'PUBLIEE' || statut === 'PROGRAMMEE' ? at(s.jours) : null,
    createdAt: at(Math.min(s.jours, 0) - 1, 15),
    updatedAt: statut === 'PUBLIEE' && i % 3 === 0 ? at(s.jours + 1, 11) : null,
    motifRejet: s.motif ?? null,
  };
});
let nextId = 100;

const summaries = () => STATE.map(summaryOf);

export function mockNewsCategories(): NewsCategory[] {
  return CATEGORIES;
}

export function mockNewsList(q: NewsQuery): NewsPage {
  return queryNews(summaries(), q, CATEGORIES);
}

export function mockNewsItem(slug: string): NewsItem {
  const n = STATE.find(x => x.slug === slug && effectiveStatus(x) === 'PUBLIEE');
  if (!n) throw new Error('404');
  return n;
}

export function mockNewsHome(): NewsSummary[] {
  return homeSelection(summaries());
}

export function mockNewsRelated(slug: string): NewsSummary[] {
  return relatedOf(summaries(), slug);
}

export function mockNewsAdminList(): NewsItem[] {
  return [...STATE].sort((a, b) => (b.datePublication ?? b.createdAt).localeCompare(a.datePublication ?? a.createdAt));
}

function uniqueSlug(base: string, id: number | null): string {
  const root = slugify(base) || 'actualite';
  let slug = root;
  for (let n = 2; STATE.some(x => x.slug === slug && x.id !== id); n++) slug = `${root}-${n}`;
  return slug;
}

export function mockNewsSave(d: NewsDraft, imageUrl: string | null): NewsItem {
  const existing = d.id ? STATE.find(x => x.id === d.id) : undefined;
  const stamp = new Date().toISOString();
  const auteur = d.auteur ? (PEOPLE.some(p => p.slug === d.auteur) ? author(d.auteur) : existing?.auteur ?? null) : existing?.auteur ?? author('leila-haddad');
  const item: NewsItem = {
    id: existing?.id ?? nextId++,
    slug: uniqueSlug(d.slug || d.titre, existing?.id ?? null),
    titre: d.titre.trim(),
    chapeau: d.chapeau.trim(),
    contenu: sanitizeArticle(d.contenu),
    categorie: CATEGORIES.find(c => c.slug === d.categorie) ?? null,
    axe: Object.values(AXES).find(a => a.slug === d.axe) ?? null,
    elementLie: d.elementLie,
    image: d.image ? { ...d.image, url: imageUrl ?? d.image.url } : null,
    auteur,
    aLaUne: d.aLaUne,
    statut: d.statut,
    datePublication: d.statut === 'PUBLIEE' ? existing?.datePublication ?? stamp : d.statut === 'PROGRAMMEE' ? d.datePublication : null,
    createdAt: existing?.createdAt ?? stamp,
    updatedAt: existing ? stamp : null,
    motifRejet: null,
  };
  if (item.aLaUne) STATE = STATE.map(x => ({ ...x, aLaUne: false }));
  STATE = existing ? STATE.map(x => (x.id === item.id ? item : x)) : [item, ...STATE];
  pushAudit({ action: existing ? 'MODIFICATION' : 'CREATION', entite: 'ACTUALITE', libelle: item.titre, entiteId: item.id });
  return item;
}

export function mockNewsFeature(id: number, aLaUne: boolean): NewsItem {
  STATE = STATE.map(x => ({ ...x, aLaUne: x.id === id ? aLaUne : aLaUne ? false : x.aLaUne }));
  const item = STATE.find(x => x.id === id)!;
  pushAudit({ action: 'MODIFICATION', entite: 'ACTUALITE', libelle: `${item.titre} : ${aLaUne ? 'mise à la une' : 'retirée de la une'}`, entiteId: id });
  return item;
}

export function mockNewsDecide(id: number, accept: boolean, motif: string | null): NewsItem {
  const stamp = new Date().toISOString();
  STATE = STATE.map(x => (x.id === id
    ? { ...x, statut: accept ? 'PUBLIEE' : 'REJETEE', motifRejet: accept ? null : motif, datePublication: accept ? stamp : null, updatedAt: stamp }
    : x));
  const item = STATE.find(x => x.id === id)!;
  pushAudit({ action: accept ? 'VALIDATION' : 'REJET', entite: 'ACTUALITE', libelle: item.titre, entiteId: id, motif: accept ? null : motif });
  return item;
}

export function mockNewsDelete(id: number): void {
  const item = STATE.find(x => x.id === id);
  STATE = STATE.filter(x => x.id !== id);
  if (item) pushAudit({ action: 'SUPPRESSION', entite: 'ACTUALITE', libelle: item.titre, entiteId: null });
}

export function mockNewsLinkOptions(type: NewsLinkType): NewsLinkOption[] {
  switch (type) {
    case 'PUBLICATION':
      return mockAllPublications().map(p => ({ ref: String(p.id), titre: p.titre, detail: [p.venue, p.date.slice(0, 4)].filter(Boolean).join(' · ') }));
    case 'PROJET':
      return mockProjects().map(p => ({ ref: p.slug, titre: p.acronyme ? `${p.acronyme} : ${p.titre}` : p.titre, detail: p.programme ?? '' }));
    case 'EVENEMENT':
      return events.map(e => ({ ref: e.slug, titre: e.titre, detail: e.debut.slice(0, 10) }));
    case 'CHERCHEUR':
      return PEOPLE.map(p => ({ ref: p.slug, titre: `${p.prenom} ${p.nom}`, detail: p.axes[0]?.nom ?? '' }));
  }
}

