import { AuditEntity } from '../../models/audit.model';
import { ImportTarget, ImportType } from '../../models/import.model';
import { IconName } from '../../shared/icon/icon';

/**
 * Champs des fiches, par type : colonnes de l'import (modèle, association, contrôles)
 * et libellés de la comparaison du journal d'audit.
 */
export type FieldKind =
  | 'text' | 'long' | 'email' | 'cin' | 'date' | 'number' | 'year' | 'url'
  | 'enum' | 'list' | 'person' | 'persons' | 'file';

export interface FieldDef {
  key: string;
  label: string;
  group: string;
  kind: FieldKind;
  required?: boolean;
  /** Obligatoire sauf si ce champ-là est associé (« Nom complet » remplace nom et prénom). */
  unless?: string;
  /** Autres intitulés reconnus pour l'association automatique. */
  aliases?: string[];
  /** Valeurs acceptées (`enum`) : code → libellé. */
  options?: Record<string, string>;
  /** Valeur de la ligne d'exemple du modèle. */
  example: string;
  /** Exclu de l'import (affiché seulement dans le journal). */
  auditOnly?: boolean;
}

export interface TargetDef {
  key: ImportTarget;
  label: string;
  singular: string;
  icon: IconName;
  description: string;
  /** Tableau d'administration correspondant. */
  route: string;
  entity: AuditEntity;
  /** Critère de rapprochement pour « Mettre à jour les fiches existantes ». */
  matchHint: string;
  fields: FieldDef[];
}

const ID = 'Identité';
const PARCOURS = 'Parcours';
const RATTACH = 'Rattachement';
const FILES = 'Fichiers';
const CONTENT = 'Contenu';
const DATES = 'Dates et lieu';

const GRADES: Record<string, string> = {
  PR: 'Professeur', MC: 'Maître de conférences', MT: 'Maître technologue',
  MA: 'Maître assistant', TE: 'Technologue', AS: 'Assistant',
};

const identity = (example: [string, string, string]): FieldDef[] => [
  { key: 'prenom', label: 'Prénom', group: ID, kind: 'text', required: true, unless: 'nomComplet', aliases: ['first name', 'prenoms'], example: example[0] },
  { key: 'nom', label: 'Nom', group: ID, kind: 'text', required: true, unless: 'nomComplet', aliases: ['nom de famille', 'last name', 'surname'], example: example[1] },
  { key: 'nomComplet', label: 'Nom complet', group: ID, kind: 'text', aliases: ['nom et prenom', 'nom prenom', 'prenom et nom', 'full name', 'nom complet'], example: '' },
  { key: 'email', label: 'E-mail', group: ID, kind: 'email', aliases: ['email', 'mail', 'courriel', 'adresse e-mail', 'adresse mail'], example: example[2] },
  { key: 'cin', label: 'CIN', group: ID, kind: 'cin', aliases: ['carte d identite', 'n cin', 'numero cin', 'cin'], example: '00000000' },
];

const photo: FieldDef = { key: 'photo', label: 'Photo', group: FILES, kind: 'file', example: '', auditOnly: true };

export const TARGETS: Record<ImportTarget, TargetDef> = {
  chercheurs: {
    key: 'chercheurs', label: 'Chercheurs', singular: 'chercheur', icon: 'users', route: '/admin/chercheurs', entity: 'CHERCHEUR',
    description: 'Enseignants-chercheurs permanents du laboratoire.',
    matchHint: 'même CIN ou même e-mail',
    fields: [
      ...identity(['Sami', 'Ben Amor', 's.benamor@exemple.tn']),
      { key: 'grade', label: 'Grade', group: PARCOURS, kind: 'enum', required: true, options: GRADES, example: 'MA' },
      { key: 'etablissement', label: 'Établissement', group: RATTACH, kind: 'text', required: true, aliases: ['institution', 'universite', 'etablissement d affectation'], example: 'ISI, Université de Tunis El Manar' },
      { key: 'axes', label: 'Axes de recherche', group: RATTACH, kind: 'list', aliases: ['axe', 'axes', 'equipe'], example: 'Science des données' },
      { key: 'bureau', label: 'Bureau', group: RATTACH, kind: 'text', example: 'B-210' },
      { key: 'orcid', label: 'ORCID', group: PARCOURS, kind: 'text', example: '0000-0002-1825-0097' },
      { key: 'biographie', label: 'Biographie', group: PARCOURS, kind: 'long', example: '', auditOnly: true },
      photo,
    ],
  },
  doctorants: {
    key: 'doctorants', label: 'Doctorants', singular: 'doctorant', icon: 'cap', route: '/admin/doctorants', entity: 'DOCTORANT',
    description: 'Thèses en cours ou soutenues, avec leurs directeurs.',
    matchHint: 'même CIN ou même e-mail',
    fields: [
      ...identity(['Meriem', 'Toumi', 'm.toumi@exemple.tn']),
      { key: 'sujet', label: 'Sujet de thèse', group: PARCOURS, kind: 'long', required: true, aliases: ['sujet', 'titre de la these', 'these'], example: 'Apprentissage fédéré pour les données médicales' },
      { key: 'directeurs', label: 'Directeur(s) de thèse', group: PARCOURS, kind: 'persons', required: true, aliases: ['directeur', 'directeurs', 'directeur de these', 'encadrant'], example: 'Leïla Haddad' },
      { key: 'coEncadrants', label: 'Co-encadrants', group: PARCOURS, kind: 'persons', aliases: ['co encadrant', 'co directeur', 'codirecteur'], example: '' },
      { key: 'axe', label: 'Axe de recherche', group: RATTACH, kind: 'text', aliases: ['axe', 'equipe'], example: 'Science des données' },
      { key: 'etablissement', label: 'Établissement d’inscription', group: RATTACH, kind: 'text', required: true, aliases: ['etablissement', 'institution', 'universite'], example: 'ISI, Université de Tunis El Manar' },
      { key: 'dateInscription', label: 'Date de première inscription', group: PARCOURS, kind: 'date', required: true, aliases: ['date d inscription', 'inscription', 'premiere inscription'], example: '15/10/2024' },
      { key: 'anneeThese', label: 'Année de thèse', group: PARCOURS, kind: 'number', aliases: ['annee', 'niveau'], example: '2' },
      { key: 'dateSoutenance', label: 'Date de soutenance', group: PARCOURS, kind: 'date', aliases: ['soutenance', 'date soutenance'], example: '' },
      { key: 'mention', label: 'Mention', group: PARCOURS, kind: 'text', example: '' },
      { key: 'manuscrit', label: 'Manuscrit', group: FILES, kind: 'file', example: '', auditOnly: true },
      photo,
    ],
  },
  masteriens: {
    key: 'masteriens', label: 'Mastériens', singular: 'mastérien', icon: 'book', route: '/admin/masteriens', entity: 'MASTERIEN',
    description: 'Mémoires de mastère de recherche encadrés au laboratoire.',
    matchHint: 'même CIN ou même e-mail',
    fields: [
      ...identity(['Youssef', 'Karoui', 'y.karoui@exemple.tn']),
      { key: 'sujet', label: 'Sujet du mémoire', group: PARCOURS, kind: 'long', required: true, aliases: ['sujet', 'titre du memoire', 'memoire'], example: 'Détection d’anomalies dans les journaux réseau' },
      { key: 'encadrant', label: 'Encadrant', group: PARCOURS, kind: 'person', required: true, aliases: ['encadrant', 'directeur', 'encadreur'], example: 'Nadia Chaabane' },
      { key: 'coEncadrants', label: 'Co-encadrants', group: PARCOURS, kind: 'persons', aliases: ['co encadrant'], example: '' },
      { key: 'axe', label: 'Axe de recherche', group: RATTACH, kind: 'text', aliases: ['axe', 'equipe'], example: 'Ingénierie des connaissances' },
      { key: 'etablissement', label: 'Établissement', group: RATTACH, kind: 'text', required: true, aliases: ['institution', 'universite'], example: 'ISI, Université de Tunis El Manar' },
      { key: 'dateInscription', label: 'Date d’inscription', group: PARCOURS, kind: 'date', required: true, aliases: ['inscription'], example: '01/10/2025' },
      { key: 'promotion', label: 'Promotion', group: PARCOURS, kind: 'text', aliases: ['annee universitaire'], example: '2025-2026' },
      { key: 'dateSoutenance', label: 'Date de soutenance', group: PARCOURS, kind: 'date', aliases: ['soutenance'], example: '' },
      photo,
    ],
  },
  cadres: {
    key: 'cadres', label: 'Cadres', singular: 'cadre', icon: 'briefcase', route: '/admin/cadres', entity: 'CADRE',
    description: 'Ingénieurs et techniciens équivalents assistant.',
    matchHint: 'même CIN ou même e-mail',
    fields: [
      ...identity(['Hela', 'Sassi', 'h.sassi@exemple.tn']),
      { key: 'grade', label: 'Grade', group: PARCOURS, kind: 'text', required: true, aliases: ['fonction', 'poste'], example: 'Ingénieur principal' },
      { key: 'etablissement', label: 'Établissement', group: RATTACH, kind: 'text', required: true, aliases: ['institution'], example: 'ISI, Université de Tunis El Manar' },
      { key: 'axe', label: 'Axe de recherche', group: RATTACH, kind: 'text', aliases: ['axe', 'equipe'], example: '' },
      { key: 'dateRecrutement', label: 'Date de recrutement', group: PARCOURS, kind: 'date', required: true, aliases: ['recrutement', 'date d affectation', 'date d entree'], example: '01/09/2022' },
      photo,
    ],
  },
  publications: {
    key: 'publications', label: 'Publications', singular: 'publication', icon: 'file', route: '/admin/publications', entity: 'PUBLICATION',
    description: 'Articles, communications et chapitres d’ouvrage.',
    matchHint: 'même DOI',
    fields: [
      { key: 'titre', label: 'Titre', group: CONTENT, kind: 'text', required: true, aliases: ['title', 'intitule'], example: 'Federated learning for clinical triage' },
      { key: 'type', label: 'Type', group: CONTENT, kind: 'enum', required: true, aliases: ['type de publication', 'nature'],
        options: { REVUE: 'Article de revue', CONFERENCE_INTERNATIONALE: 'Conférence internationale', CONFERENCE_NATIONALE: 'Conférence nationale', CHAPITRE: 'Chapitre d’ouvrage', THESE: 'Thèse' },
        example: 'REVUE' },
      { key: 'auteurs', label: 'Auteurs', group: CONTENT, kind: 'persons', required: true, aliases: ['authors', 'auteur'], example: 'Leïla Haddad | Meriem Toumi' },
      { key: 'annee', label: 'Année', group: CONTENT, kind: 'year', required: true, aliases: ['annee de publication', 'year'], example: '2025' },
      { key: 'venue', label: 'Revue ou conférence', group: CONTENT, kind: 'text', aliases: ['revue', 'journal', 'conference', 'source'], example: 'Journal of Biomedical Informatics' },
      { key: 'doi', label: 'DOI', group: CONTENT, kind: 'text', aliases: ['identifiant doi'], example: '10.1000/exemple.2025.001' },
      { key: 'resume', label: 'Résumé', group: CONTENT, kind: 'long', aliases: ['abstract'], example: '' },
      { key: 'motsCles', label: 'Mots-clés', group: CONTENT, kind: 'list', aliases: ['keywords', 'mots cles'], example: 'apprentissage fédéré | santé' },
      { key: 'axes', label: 'Axes de recherche', group: CONTENT, kind: 'list', aliases: ['axe'], example: '' },
      { key: 'pdf', label: 'Fichier PDF', group: FILES, kind: 'file', example: '', auditOnly: true },
    ],
  },
  evenements: {
    key: 'evenements', label: 'Événements', singular: 'événement', icon: 'calendar', route: '/admin/evenements', entity: 'EVENEMENT',
    description: 'Séminaires, journées, ateliers et soutenances.',
    matchHint: 'même titre et même date de début',
    fields: [
      { key: 'titre', label: 'Titre', group: CONTENT, kind: 'text', required: true, aliases: ['intitule', 'evenement'], example: 'Séminaire : graphes de connaissances' },
      { key: 'type', label: 'Type', group: CONTENT, kind: 'enum', required: true,
        options: { CONFERENCE: 'Conférence', SEMINAIRE: 'Séminaire', JOURNEE: 'Journée scientifique', ATELIER: 'Atelier', SOUTENANCE: 'Soutenance' },
        example: 'SEMINAIRE' },
      { key: 'dateDebut', label: 'Date de début', group: DATES, kind: 'date', required: true, aliases: ['date', 'debut'], example: '12/03/2026' },
      { key: 'heureDebut', label: 'Heure de début', group: DATES, kind: 'text', aliases: ['heure'], example: '14:00' },
      { key: 'dateFin', label: 'Date de fin', group: DATES, kind: 'date', aliases: ['fin'], example: '' },
      { key: 'lieu', label: 'Lieu', group: DATES, kind: 'text', aliases: ['salle', 'adresse'], example: 'Amphithéâtre A, ISI' },
      { key: 'intervenants', label: 'Intervenants', group: CONTENT, kind: 'list', aliases: ['orateurs', 'intervenant'], example: 'Nadia Chaabane' },
      { key: 'description', label: 'Description', group: CONTENT, kind: 'long', example: '' },
      { key: 'affiche', label: 'Affiche', group: FILES, kind: 'file', example: '', auditOnly: true },
    ],
  },
  projets: {
    key: 'projets', label: 'Projets', singular: 'projet', icon: 'flask', route: '/admin/projets', entity: 'PROJET',
    description: 'Projets de recherche nationaux et internationaux.',
    matchHint: 'même titre',
    fields: [
      { key: 'titre', label: 'Titre', group: CONTENT, kind: 'text', required: true, aliases: ['intitule', 'projet'], example: 'Plateforme de données de santé' },
      { key: 'acronyme', label: 'Acronyme', group: CONTENT, kind: 'text', aliases: ['sigle'], example: 'SANTEDATA' },
      { key: 'responsable', label: 'Responsable', group: CONTENT, kind: 'person', required: true, aliases: ['coordinateur', 'porteur'], example: 'Leïla Haddad' },
      { key: 'membres', label: 'Membres', group: CONTENT, kind: 'persons', aliases: ['participants', 'equipe'], example: 'Hichem Trabelsi | Amira Gharbi' },
      { key: 'dateDebut', label: 'Date de début', group: DATES, kind: 'date', required: true, aliases: ['debut'], example: '01/01/2025' },
      { key: 'dateFin', label: 'Date de fin', group: DATES, kind: 'date', aliases: ['fin'], example: '31/12/2027' },
      { key: 'financement', label: 'Financement', group: CONTENT, kind: 'text', aliases: ['bailleur', 'programme'], example: 'PRF' },
      { key: 'description', label: 'Description', group: CONTENT, kind: 'long', example: '' },
    ],
  },
};

export const IMPORT_TYPES: { key: ImportType; label: string; icon: IconName; description: string }[] = [
  ...Object.values(TARGETS).map(t => ({ key: t.key, label: t.label, icon: t.icon, description: t.description })),
  { key: 'rapport', label: 'Rapport d’activité 2025', icon: 'chart', description: 'Classeur Excel : une feuille par type de données.' },
];

export const isTarget = (t: string | null | undefined): t is ImportTarget => !!t && t in TARGETS;

export function importableFields(target: ImportTarget): FieldDef[] {
  return TARGETS[target].fields.filter(f => !f.auditOnly);
}

/** Champs d'un élément du journal, pour libeller la comparaison. */
export function fieldsForEntity(entity: AuditEntity): FieldDef[] {
  return Object.values(TARGETS).find(t => t.entity === entity)?.fields ?? [];
}
