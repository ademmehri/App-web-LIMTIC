/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé par StudentService seulement si `environment.useMocks` est vrai
 * (environment.development.ts). Noms, sujets, CIN et dates sont inventés ;
 * aucune photo : les avatars utilisent les initiales.
 * Les modifications faites depuis l'administration durent le temps de la session.
 */
import { GradeCode, ResearchAxis, ResearcherPublication } from '../models/researcher.model';
import {
  AdminStudent, DefenseInput, Masterien, ProfileSupervisor, Student, StudentDocument, StudentInput,
  StudentProfile, StudentStep, StudentSupervisor, StudentType, ValidationStatus,
} from '../models/student.model';
import { AXES, PEOPLE, slugify } from './researchers.mock';

type AxeKey = keyof typeof AXES;
const ISI = 'ISI, Université de Tunis El Manar';
const FST = 'FST, Université de Tunis El Manar';
const ENSI = 'ENSI, Université de la Manouba';

/** [prénom, nom, sujet, encadrant, co-encadrant, axe, inscription, soutenance, mention, établissement, validation] */
type Seed = [string, string, string, string, string | null, AxeKey, string, string | null, string | null, string?, ValidationStatus?];

const PHD: Seed[] = [
  ['Asma', 'Belhaj', 'Apprentissage fédéré respectueux de la vie privée pour l’analyse de dossiers médicaux répartis', 'leila-haddad', 'amira-gharbi', 'ia', '2022-10-14', null, null],
  ['Omar', 'Khemiri', 'Quantification de l’incertitude dans les réseaux de neurones profonds appliqués au diagnostic', 'leila-haddad', null, 'ia', '2021-11-02', '2025-06-12', 'Très honorable'],
  ['Hela', 'Dridi', 'Équité algorithmique des modèles de scoring : mesures, biais et correction', 'leila-haddad', 'sonia-ferchichi', 'ia', '2024-10-21', null, null],
  ['Skander', 'Mabrouk', 'Explicabilité contrefactuelle pour les modèles de prévision de séries temporelles', 'leila-haddad', null, 'ia', '2023-10-09', null, null],
  ['Rania', 'Toumi', 'Complétion de graphes de connaissances par plongements relationnels contextuels', 'nadia-chaabane', null, 'kg', '2022-10-18', null, null],
  ['Fares', 'Sellami', 'Intégration sémantique de sources de données ouvertes hétérogènes', 'nadia-chaabane', 'olfa-mejri', 'data', '2020-10-26', '2026-03-05', 'Très honorable avec félicitations du jury'],
  ['Mariem', 'Jaziri', 'Détection d’anomalies dans des flux de données massifs à l’aide de graphes temporels', 'nadia-chaabane', null, 'data', '2025-10-13', null, null],
  ['Youssef', 'Chebbi', 'Segmentation d’images médicales par apprentissage faiblement supervisé', 'hichem-trabelsi', 'yassine-ammari', 'img', '2023-11-06', null, null],
  ['Nour', 'Ayari', 'Reconnaissance d’actions humaines dans la vidéo par transformeurs spatio-temporels', 'hichem-trabelsi', null, 'img', '2021-10-25', '2025-11-20', 'Très honorable'],
  ['Ahmed', 'Kraiem', 'Restauration d’images de documents anciens par modèles génératifs', 'hichem-trabelsi', null, 'img', '2022-10-10', null, null],
  ['Syrine', 'Lahmar', 'Raisonnement ontologique pour la conformité réglementaire des processus métier', 'olfa-mejri', null, 'kg', '2024-10-28', null, null, FST],
  ['Karim', 'Boughanmi', 'Alignement d’ontologies biomédicales à grande échelle', 'olfa-mejri', 'nadia-chaabane', 'kg', '2020-11-09', '2025-02-27', 'Très honorable', FST],
  ['Imen', 'Hammami', 'Modèles de langage compacts pour l’arabe dialectal tunisien', 'amira-gharbi', 'leila-haddad', 'ia', '2023-10-16', null, null],
  ['Bassem', 'Riahi', 'Évolution dirigée par les modèles des systèmes d’information patrimoniaux', 'walid-jlassi', 'mehdi-bouaziz', 'si', '2022-11-21', null, null],
  ['Wiem', 'Gaaloul', 'Fouille de processus pour l’amélioration des parcours de soins', 'walid-jlassi', null, 'si', '2021-10-11', '2026-06-18', 'Très honorable'],
  ['Achraf', 'Mzoughi', 'Qualité des données dans les entrepôts orientés colonnes', 'sonia-ferchichi', null, 'data', '2024-10-07', null, null],
  ['Emna', 'Bouzid', 'Recommandation explicable fondée sur les graphes d’interactions', 'sonia-ferchichi', 'nadia-chaabane', 'data', '2025-10-20', null, null],
  ['Hamza', 'Labidi', 'Suivi multi-objets en environnement urbain par fusion de capteurs', 'rim-saidi', null, 'img', '2023-10-23', null, null],
  ['Sarra', 'Mhiri', 'Conception assistée des architectures micro-services à partir des exigences', 'mehdi-bouaziz', null, 'si', '2022-10-31', null, null, ENSI],
  ['Ghassen', 'Ouni', 'Apprentissage par renforcement pour l’ordonnancement de tâches en nuage', 'leila-haddad', 'amira-gharbi', 'ia', '2020-10-19', '2026-01-23', 'Très honorable'],
  ['Amel', 'Zribi', 'Extraction d’information dans les textes juridiques en langue arabe', 'nadia-chaabane', 'bilel-hamdi', 'kg', '2024-11-04', null, null],
  ['Mohamed', 'Hachicha', 'Vision embarquée économe en énergie pour l’agriculture de précision', 'hichem-trabelsi', 'rim-saidi', 'img', '2025-10-27', null, null],
  ['Ines', 'Garbaya', 'Gouvernance des données de recherche et principes FAIR', 'karim-mansouri', 'walid-jlassi', 'si', '2019-10-21', '2025-07-03', 'Honorable'],
  ['Talel', 'Ben Salem', 'Robustesse des classifieurs profonds face aux attaques adverses', 'amira-gharbi', null, 'ia', '2026-10-12', null, null, ISI, 'SOUMIS'],
  ['Dorra', 'Kammoun', 'Génération de requêtes SPARQL à partir de questions en langage naturel', 'olfa-mejri', null, 'kg', '2026-10-19', null, null, FST, 'BROUILLON'],
];

const MASTER: Seed[] = [
  ['Lina', 'Bouslama', 'Classification de radiographies thoraciques par réseaux convolutifs légers', 'amira-gharbi', null, 'ia', '2025-10-06', null, null],
  ['Aziz', 'Ferjani', 'Tableau de bord de qualité des données pour un système hospitalier', 'sonia-ferchichi', null, 'data', '2025-10-06', null, null],
  ['Meriem', 'Saadi', 'Annotation semi-automatique de corpus juridiques', 'nadia-chaabane', null, 'kg', '2025-10-13', null, null],
  ['Rayen', 'Brahmi', 'Détection de défauts sur des pièces industrielles par vision', 'rim-saidi', 'hichem-trabelsi', 'img', '2025-10-06', null, null],
  ['Chaima', 'Jouini', 'Modélisation des processus d’inscription universitaire en BPMN', 'walid-jlassi', null, 'si', '2025-10-13', null, null],
  ['Nidhal', 'Tlili', 'Résumé automatique d’articles scientifiques en français', 'leila-haddad', 'amira-gharbi', 'ia', '2026-10-05', null, null],
  ['Yosra', 'Mrad', 'Visualisation interactive de graphes de co-publication', 'sonia-ferchichi', null, 'data', '2026-10-05', null, null],
  ['Firas', 'Hadded', 'Comparaison d’outils de rétro-ingénierie de bases de données', 'mehdi-bouaziz', null, 'si', '2026-10-12', null, null],
  ['Khouloud', 'Abidi', 'Prévision de la demande énergétique par modèles hybrides', 'leila-haddad', null, 'ia', '2024-10-07', '2025-07-10', 'Très bien'],
  ['Wassim', 'Sghaier', 'Moteur de recherche sémantique pour un fonds documentaire', 'olfa-mejri', null, 'kg', '2024-10-07', '2025-06-26', 'Bien', FST],
  ['Oumayma', 'Trabelsi', 'Reconnaissance de l’écriture manuscrite arabe', 'hichem-trabelsi', null, 'img', '2024-10-14', '2025-07-02', 'Très bien'],
  ['Seif', 'Nasri', 'Migration d’un système d’information vers une architecture orientée événements', 'walid-jlassi', 'mehdi-bouaziz', 'si', '2024-10-14', '2025-09-18', 'Assez bien'],
  ['Hiba', 'Messaoudi', 'Détection de discours haineux sur les réseaux sociaux', 'amira-gharbi', null, 'ia', '2024-10-07', null, null],
  ['Malek', 'Chaouch', 'Nettoyage de données d’état civil numérisées', 'sonia-ferchichi', null, 'data', '2025-10-06', '2026-07-08', 'Bien'],
  ['Sirine', 'Aloui', 'Ontologie des compétences pour l’orientation universitaire', 'nadia-chaabane', null, 'kg', '2025-10-06', '2026-06-30', 'Très bien'],
  ['Montassar', 'Gharsalli', 'Comptage de piétons par caméra à faible résolution', 'rim-saidi', null, 'img', '2025-10-13', '2026-09-24', 'Bien', ISI, 'SOUMIS'],
];

const BY_SLUG = new Map(PEOPLE.map(p => [p.slug, p]));

function supervisor(slug: string): StudentSupervisor {
  const p = BY_SLUG.get(slug);
  return p ? { nom: p.nom, prenom: p.prenom, slug } : { nom: slug, prenom: '', slug: null };
}

function axis(key: AxeKey | string | null): ResearchAxis | null {
  if (!key) return null;
  return (AXES as Record<string, ResearchAxis>)[key] ?? Object.values(AXES).find(a => a.slug === key) ?? null;
}

/** Début de l'année universitaire (septembre) contenant la date. */
function academicStart(d: Date): number {
  return d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
}

function thesisYear(inscription: string, end: string | null): number {
  const last = end ? new Date(end) : new Date();
  return Math.max(1, academicStart(last) - academicStart(new Date(inscription)) + 1);
}

function promotionOf(inscription: string): string {
  const y = academicStart(new Date(inscription));
  return `${y}-${y + 1}`;
}

let nextId = 1;
const fakeCin = (id: number) => String(4_100_000 + id * 7_919).padStart(8, '0').slice(-8);

function fromSeed(type: StudentType, s: Seed): AdminStudent {
  const [prenom, nom, sujet, enc, co, axe, insc, def, mention, etab = ISI, validation = 'VALIDE'] = s;
  const id = nextId++;
  const base = {
    id, slug: slugify(`${prenom} ${nom}`), prenom, nom, photoUrl: null, sujet,
    coEncadrants: co ? [supervisor(co)] : [], axe: axis(axe), etablissement: etab,
    dateInscription: insc, dateSoutenance: def, mention, cin: fakeCin(id), validation,
  };
  return type === 'doctorants'
    ? { ...base, directeurs: [supervisor(enc)], anneeThese: thesisYear(insc, def), statut: def ? 'SOUTENU' : 'EN_COURS' }
    : { ...base, encadrant: supervisor(enc), promotion: promotionOf(insc), statut: def ? 'DIPLOME' : 'EN_COURS' };
}

/** Genre déclaré (fictif) ; laissé vide pour quelques fiches afin de tester les formulations neutres. */
const FEMALE = new Set(['Asma', 'Hela', 'Rania', 'Mariem', 'Syrine', 'Imen', 'Wiem', 'Emna', 'Sarra', 'Amel', 'Ines', 'Dorra',
  'Lina', 'Meriem', 'Chaima', 'Yosra', 'Khouloud', 'Oumayma', 'Hiba', 'Sirine']);
const NO_GENRE = new Set(['Nour', 'Malek', 'Skander']);

const STORE: Record<StudentType, (AdminStudent & { archive?: boolean })[]> = {
  doctorants: PHD.map(s => fromSeed('doctorants', s)),
  masteriens: MASTER.map(s => fromSeed('masteriens', s)),
};
for (const list of Object.values(STORE)) {
  for (const st of list) st.genre = NO_GENRE.has(st.prenom) ? null : FEMALE.has(st.prenom) ? 'F' : 'M';
}

/** Retire les champs réservés à l'administration. */
function toPublic(s: AdminStudent): Student {
  const { cin: _cin, validation: _validation, importId: _importId, ...pub } = s as AdminStudent & { archive?: boolean };
  delete (pub as { archive?: boolean }).archive;
  return pub as Student;
}

export function mockList(type: StudentType): Student[] {
  return STORE[type].filter(s => !s.archive && s.validation === 'VALIDE').map(toPublic);
}

export function mockAdminList(type: StudentType): AdminStudent[] {
  return STORE[type].filter(s => !s.archive).map(s => ({ ...s }));
}

export function mockGet(type: StudentType, slug: string): Student {
  const found = mockList(type).find(s => s.slug === slug);
  if (!found) throw new Error('404');
  return found;
}

function find(type: StudentType, id: number) {
  const s = STORE[type].find(x => x.id === id);
  if (!s) throw new Error('404');
  return s;
}

function apply(type: StudentType, target: AdminStudent, input: StudentInput): AdminStudent {
  const [main] = input.encadrants;
  const common = {
    prenom: input.prenom.trim(), nom: input.nom.trim(), sujet: input.sujet.trim(),
    slug: slugify(`${input.prenom} ${input.nom}`),
    coEncadrants: input.coEncadrants.map(supervisor), axe: axis(input.axe),
    etablissement: input.etablissement.trim(), dateInscription: input.dateInscription,
    cin: input.cin, validation: input.validation,
  };
  if (type === 'doctorants') {
    return Object.assign(target, common, {
      directeurs: input.encadrants.map(supervisor),
      anneeThese: input.anneeThese ?? thesisYear(input.dateInscription, target.dateSoutenance),
    });
  }
  return Object.assign(target, common, {
    encadrant: supervisor(main), promotion: input.promotion || promotionOf(input.dateInscription),
  });
}

export function mockCreate(type: StudentType, input: StudentInput): AdminStudent {
  const blank = { id: nextId++, statut: 'EN_COURS', dateSoutenance: null, mention: null, photoUrl: null };
  const created = apply(type, blank as unknown as AdminStudent, input);
  STORE[type].unshift(created);
  return { ...created };
}

/** Fiche créée par un import (assistant d'import, données fictives). */
export function mockCreateFromImport(type: StudentType, input: StudentInput, importId: number): void {
  const blank = { id: nextId++, statut: 'EN_COURS', dateSoutenance: null, mention: null, photoUrl: null, importId };
  STORE[type].unshift(apply(type, blank as unknown as AdminStudent, input));
}

/** Annulation d'un import : les fiches qu'il a créées sont retirées. */
export function mockUndoImport(importId: number): number {
  let n = 0;
  for (const list of Object.values(STORE)) {
    for (const s of list) if (s.importId === importId && !s.archive) { s.archive = true; n++; }
  }
  return n;
}

export function mockUpdate(type: StudentType, id: number, input: StudentInput): AdminStudent {
  return { ...apply(type, find(type, id), input) };
}

export function mockDefend(type: StudentType, id: number, d: DefenseInput): AdminStudent {
  const s = find(type, id) as AdminStudent;
  Object.assign(s, { dateSoutenance: d.dateSoutenance, mention: d.mention, statut: type === 'doctorants' ? 'SOUTENU' : 'DIPLOME' });
  return { ...s };
}

export function mockArchive(type: StudentType, id: number): void {
  find(type, id).archive = true;
}

export function mockExport(type: StudentType): Blob {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Nom', 'Prénom', 'Sujet', type === 'doctorants' ? 'Directeur' : 'Encadrant', 'Axe', 'Établissement',
    'Inscription', 'Statut', 'Soutenance', 'Mention'];
  const rows = mockAdminList(type).map(s => {
    const enc = 'directeurs' in s ? s.directeurs[0] : (s as Masterien).encadrant;
    return [s.nom, s.prenom, s.sujet, `${enc?.prenom ?? ''} ${enc?.nom ?? ''}`.trim(), s.axe?.nom, s.etablissement,
      s.dateInscription, s.statut, s.dateSoutenance, s.mention];
  });
  const csv = [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n');
  return new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
}

// ── Fiches publiques ─────────────────────────────────────────────────

interface Featured {
  resume: string;
  motsCles: string[];
  biographie?: string;
  liens?: StudentProfile['liens'];
  avancement?: number;
  soutenancePrevue?: string;
  validationSujet?: string;
  preSoutenance?: string;
  /** [titre, lieu de publication, date, type] */
  publications?: [string, string, string, ResearcherPublication['type']][];
  /** [type, titre, format, taille en octets, public] */
  documents?: [StudentDocument['type'], string, StudentDocument['format'], number, boolean][];
}

const FEATURED: Record<string, Featured> = {
  'asma-belhaj': {
    resume: 'Les dossiers médicaux sont répartis entre établissements qui ne peuvent pas partager leurs données. '
      + 'Cette thèse étudie l’apprentissage fédéré comme moyen d’entraîner des modèles prédictifs communs sans '
      + 'centraliser les données des patients. Elle propose un protocole d’agrégation robuste à l’hétérogénéité '
      + 'des sites, évalue le compromis entre confidentialité différentielle et performance, et mesure la '
      + 'stabilité des modèles obtenus sur des cohortes de taille très variable. Une plateforme expérimentale '
      + 'reproduisant quatre établissements fictifs permet de comparer les approches dans des conditions '
      + 'contrôlées. Les résultats montrent qu’un ajustement local des pondérations réduit l’écart de performance '
      + 'entre petits et grands sites tout en respectant un budget de confidentialité fixé.',
    motsCles: ['Apprentissage fédéré', 'Confidentialité différentielle', 'Santé numérique', 'Données réparties'],
    biographie: 'Ingénieure en informatique de l’ISI, elle s’intéresse aux méthodes d’apprentissage respectueuses de la vie privée.',
    liens: { googleScholar: 'https://scholar.google.com/', orcid: 'https://orcid.org/' },
    soutenancePrevue: '2027-06-30',
    publications: [
      ['Agrégation pondérée pour l’apprentissage fédéré sur des sites hospitaliers hétérogènes', 'Journal of Biomedical Informatics', '2024-05-14', 'REVUE'],
      ['Mesurer la fuite d’information dans les modèles fédérés de prédiction clinique', 'Conférence EGC', '2023-11-22', 'CONFERENCE_NATIONALE'],
      ['Federated learning under differential privacy: a benchmark on tabular medical data', 'IEEE ICHI', '2025-06-10', 'CONFERENCE_INTERNATIONALE'],
    ],
  },
  'omar-khemiri': {
    resume: 'Les réseaux de neurones profonds produisent des prédictions dont la fiabilité est difficile à évaluer. '
      + 'Cette thèse compare les principales méthodes de quantification de l’incertitude — ensembles, inférence '
      + 'bayésienne approchée et prédiction conforme — sur des tâches de diagnostic à partir d’images médicales, '
      + 'et propose un critère de calibration adapté aux décisions cliniques.',
    motsCles: ['Incertitude', 'Apprentissage profond', 'Calibration', 'Imagerie médicale'],
    liens: { orcid: 'https://orcid.org/', linkedin: 'https://www.linkedin.com/' },
    preSoutenance: '2025-04-03',
    publications: [
      ['Calibration des réseaux convolutifs pour le diagnostic assisté', 'Revue d’intelligence artificielle', '2023-03-02', 'REVUE'],
      ['Conformal prediction for medical image triage', 'MICCAI Workshop', '2024-10-08', 'CONFERENCE_INTERNATIONALE'],
    ],
    documents: [
      ['MANUSCRIT', 'Manuscrit de thèse', 'PDF', 6_815_744, true],
      ['PRESENTATION', 'Présentation de soutenance', 'PDF', 2_516_582, true],
      ['RESUME_ETENDU', 'Résumé étendu', 'PDF', 412_000, false],
    ],
  },
  'hela-dridi': {
    resume: 'Les modèles de scoring utilisés pour l’octroi de crédit peuvent reproduire des biais présents dans '
      + 'les données historiques. Cette thèse recense les mesures d’équité existantes, étudie leurs incompatibilités '
      + 'et propose une méthode de correction en post-traitement évaluée sur des jeux de données publics.',
    motsCles: ['Équité algorithmique', 'Scoring', 'Biais'],
  },
  'imen-hammami': {
    resume: 'Cette thèse porte sur la conception de modèles de langage compacts pour l’arabe dialectal tunisien, '
      + 'langue peu dotée en ressources annotées.',
    motsCles: ['Traitement automatique des langues', 'Arabe dialectal', 'Modèles de langage'],
    avancement: 70,
  },
  'khouloud-abidi': {
    resume: 'Ce mémoire compare des modèles statistiques et des réseaux récurrents pour la prévision de la demande '
      + 'énergétique horaire, et propose un modèle hybride évalué sur deux années de données publiques.',
    motsCles: ['Séries temporelles', 'Prévision', 'Énergie'],
    validationSujet: '2024-12-10',
    documents: [['MEMOIRE', 'Mémoire de mastère', 'PDF', 3_145_728, true]],
  },
  'lina-bouslama': {
    resume: 'Ce mémoire évalue des architectures convolutives légères pour la classification de radiographies '
      + 'thoraciques sur du matériel à faibles ressources.',
    motsCles: ['Vision par ordinateur', 'Imagerie médicale', 'Modèles légers'],
    validationSujet: '2025-12-15',
  },
};

const FILE_BASE = 'https://example.org/limtic-fictif/';

function gradeOf(slug: string | null): GradeCode | null {
  return slug ? BY_SLUG.get(slug)?.grade ?? null : null;
}

function mainSupervisors(s: Student): StudentSupervisor[] {
  return 'directeurs' in s ? s.directeurs : [s.encadrant];
}

function pubsFor(s: Student, f: Featured | undefined): ResearcherPublication[] {
  const main = mainSupervisors(s)[0];
  return (f?.publications ?? []).map(([titre, venue, date, type], i) => ({
    id: s.id * 100 + i, titre, type, venue, date, classement: null, doi: null, pdfUrl: null,
    motsCles: f?.motsCles.slice(0, 2) ?? [],
    auteurs: [
      { prenom: s.prenom, nom: s.nom, slug: null, photoUrl: null },
      ...(main ? [{ prenom: main.prenom, nom: main.nom, slug: main.slug, photoUrl: null }] : []),
    ],
  }));
}

function docsFor(s: Student, f: Featured | undefined): StudentDocument[] {
  return (f?.documents ?? []).map(([type, titre, format, taille, isPublic], i) => ({
    id: s.id * 10 + i, type, titre, format, taille, public: isPublic,
    url: `${FILE_BASE}${s.slug}-${i + 1}.${format.toLowerCase()}`,
    date: s.dateSoutenance ?? s.dateInscription,
  }));
}

function stepsFor(s: Student, f: Featured | undefined, pubs: ResearcherPublication[], docs: StudentDocument[]): StudentStep[] {
  const thesis = 'directeurs' in s;
  const done = s.statut !== 'EN_COURS';
  const steps: StudentStep[] = [{
    type: 'INSCRIPTION', titre: thesis ? 'Inscription en thèse' : 'Inscription en mastère', date: s.dateInscription,
    description: `Première inscription — ${s.etablissement}.`, statut: 'TERMINEE',
  }];
  if (f?.validationSujet) {
    steps.push({
      type: 'VALIDATION_SUJET', titre: 'Validation du sujet', date: f.validationSujet,
      description: 'Sujet validé par la commission de mastère.', statut: 'TERMINEE',
    });
  }
  if (thesis && pubs.length) {
    const sorted = [...pubs].sort((a, b) => a.date.localeCompare(b.date));
    const many = pubs.length > 1;
    steps.push({
      type: 'PUBLICATION', titre: 'Publications', date: sorted[0].date,
      description: `${pubs.length} publication${many ? 's' : ''} issue${many ? 's' : ''} des travaux de thèse.`,
      statut: done ? 'TERMINEE' : 'EN_COURS',
      fichiers: sorted.map(p => ({ titre: p.titre, type: 'PUBLICATION', url: `/publications?q=${encodeURIComponent(p.titre)}` })),
    });
  }
  if (f?.preSoutenance) {
    steps.push({
      type: 'PRE_SOUTENANCE', titre: 'Pré-soutenance', date: f.preSoutenance,
      description: 'Présentation des travaux devant le comité de suivi.', statut: 'TERMINEE',
    });
  }
  const manuscript = docs.find(d => d.public && (d.type === 'MANUSCRIT' || d.type === 'MEMOIRE'));
  const title = thesis ? 'Soutenance de thèse' : 'Soutenance du mémoire';
  steps.push(done
    ? {
      type: 'SOUTENANCE', titre: title, date: s.dateSoutenance, statut: 'TERMINEE',
      description: s.mention ? `Mention ${s.mention}.` : null,
      fichiers: manuscript ? [{ titre: manuscript.titre, type: 'PDF', url: manuscript.url }] : [],
    }
    : {
      type: 'SOUTENANCE', titre: title, date: f?.soutenancePrevue ?? null, statut: 'A_VENIR',
      description: f?.soutenancePrevue ? null : 'Date non encore fixée.',
    });
  return steps;
}

export function mockProfile(type: StudentType, slug: string): StudentProfile {
  const s = mockGet(type, slug);
  const f = FEATURED[slug];
  const pubs = pubsFor(s, f);
  const docs = docsFor(s, f);
  const thesis = 'directeurs' in s;
  const encadrants: ProfileSupervisor[] = [
    ...mainSupervisors(s).map(p => ({
      ...p, photoUrl: null, grade: gradeOf(p.slug), role: thesis ? 'DIRECTEUR' as const : 'ENCADRANT' as const,
    })),
    ...s.coEncadrants.map(p => ({ ...p, photoUrl: null, grade: gradeOf(p.slug), role: 'CO_ENCADRANT' as const })),
  ];
  return {
    ...s,
    resume: f?.resume ?? null,
    motsCles: f?.motsCles ?? [],
    biographie: f?.biographie ?? null,
    encadrants,
    etapes: stepsFor(s, f, pubs, docs),
    avancement: f?.avancement ?? null,
    dateSoutenancePrevue: f?.soutenancePrevue ?? null,
    nbPublications: pubs.length,
    liens: f?.liens ?? {},
  } as StudentProfile;
}

export function mockProfilePublications(type: StudentType, slug: string): ResearcherPublication[] {
  return pubsFor(mockGet(type, slug), FEATURED[slug]);
}

/** L'endpoint public ne renvoie que les documents publics. */
export function mockDocuments(type: StudentType, slug: string): StudentDocument[] {
  return docsFor(mockGet(type, slug), FEATURED[slug]).filter(d => d.public);
}

export function mockPeers(type: StudentType, axe: string, exclude: string, limit: number): Student[] {
  return mockList(type)
    .filter(s => s.axe?.slug === axe && s.slug !== exclude && s.statut === 'EN_COURS')
    .slice(0, limit);
}
