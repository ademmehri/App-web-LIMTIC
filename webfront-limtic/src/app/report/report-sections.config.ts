import { SectionCode, SummaryKey } from '../models/report.model';
import { IconName } from '../shared/icon/icon';

/**
 * Configuration des 18 rubriques du rapport d'activité (un formulaire F = un tableau du rapport) :
 * titre, groupe, phrase d'aide, colonnes du tableau, champs de saisie, source des données et règles de
 * complétude. Utilisée par l'écran « Formulaires », la validation, les contrôles et la génération ; le
 * serveur applique les mêmes définitions (docs/backend-todo.md, Y-19).
 *
 * `colonnes.origine` dit d'où viennent les colonnes :
 * - `rapport-2025` : relevées dans le tableau du rapport 2025 ;
 * - `cahier-des-charges` : champs imposés par le cahier des charges, ordre à vérifier sur le rapport 2025 ;
 * - `a-confirmer` : proposition à confirmer avec le rapport 2025 (document absent du dépôt).
 */

export type SectionGroupKey = 'structure' | 'effectifs' | 'production' | 'formation' | 'ouverture' | 'budget';

export const SECTION_GROUPS: { key: SectionGroupKey; label: string }[] = [
  { key: 'structure', label: 'Structure' },
  { key: 'effectifs', label: 'Effectifs' },
  { key: 'production', label: 'Production scientifique' },
  { key: 'formation', label: 'Formation par la recherche' },
  { key: 'ouverture', label: 'Ouverture' },
  { key: 'budget', label: 'Budget' },
];

/** Données déjà gérées sur le site : la rubrique les affiche au lieu d'une seconde saisie. */
export type SiteEntity = 'parametres' | 'chercheurs' | 'doctorants' | 'cadres' | 'masteriens' | 'publications' | 'evenements' | 'projets';

export type SectionSource =
  | { kind: 'site'; entity: SiteEntity; ecran: string; route: string; filtre: string }
  | { kind: 'saisie' };

export type ColumnKind = 'text' | 'cin' | 'date' | 'year' | 'number' | 'money' | 'persons' | 'file';

export interface ColumnDef {
  key: string;
  label: string;
  kind?: ColumnKind;
  width?: 'xs' | 'sm' | 'md' | 'lg';
}

export type FieldKind = 'text' | 'long' | 'date' | 'year' | 'number' | 'select' | 'persons' | 'file' | 'cin';

/** Listes de référence des champs `select` (voir `REFERENCE_LISTS`). */
export type ReferenceList = 'universites' | 'etablissements' | 'typeConvention' | 'officeBrevet' | 'statutBrevet' | 'typeHabilitation' | 'chercheurs';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** Clé de la section du formulaire (`FormSectionDef.key`). */
  section: string;
  required?: boolean;
  /** Explication affichée par l'icône « i ». */
  hint?: string;
  list?: ReferenceList;
  placeholder?: string;
  /** Pleine largeur dans la grille du formulaire. */
  full?: boolean;
}

export interface FormSectionDef {
  key: string;
  title: string;
  help: string;
}

export interface ReportSectionConfig {
  code: SectionCode;
  titre: string;
  titreCourt: string;
  groupe: SectionGroupKey;
  icone: IconName;
  /** Ce que le rapport attend dans ce tableau. */
  aide: string;
  /** `form` : F1, F2, F18 ; `table` : une ligne par élément. */
  disposition: 'table' | 'form';
  source: SectionSource;
  colonnes: { origine: 'rapport-2025' | 'cahier-des-charges' | 'a-confirmer'; liste: ColumnDef[] };
  /** Formulaire des rubriques propres au rapport. */
  formulaire?: { sections: FormSectionDef[]; champs: FieldDef[] };
  /** Colonnes qui doivent être renseignées pour que la ligne soit complète dans le rapport. */
  completude: { cle: string; message: string }[];
  /** Unité, pour les phrases (« 5 thèses »). */
  unite: [string, string];
  /** Type de l'assistant d'import correspondant. */
  importType?: 'chercheurs' | 'doctorants' | 'masteriens' | 'cadres' | 'publications' | 'evenements' | 'projets';
}

const site = (entity: SiteEntity, ecran: string, route: string, filtre: string): SectionSource => ({ kind: 'site', entity, ecran, route, filtre });
const saisie: SectionSource = { kind: 'saisie' };

const COMMON_HINT = {
  cin: 'Carte d’identité nationale : 8 chiffres. Masquée à l’écran, visible seulement de l’administration et de la direction.',
  etablissement: 'Établissement d’inscription ou d’affectation, tel qu’il figure sur la fiche.',
  universite: 'Université de rattachement de l’établissement.',
};

export const REPORT_SECTIONS: ReportSectionConfig[] = [
  {
    code: 'F1', titre: 'Identité de la structure', titreCourt: 'Identité', groupe: 'structure', icone: 'building',
    aide: 'Dénomination, code et rattachement de la structure, chef de la structure et coordonnées. Lues dans les paramètres du site.',
    disposition: 'form', source: site('parametres', 'Paramètres généraux', '/admin/parametres/general', 'Paramètres en vigueur'),
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'denomination', label: 'Dénomination' }, { key: 'code', label: 'Code' }, { key: 'etablissement', label: 'Établissement de rattachement' },
      { key: 'universite', label: 'Université' }, { key: 'chef', label: 'Chef de la structure' }, { key: 'telephone', label: 'Téléphone' },
      { key: 'email', label: 'E-mail' }, { key: 'adresse', label: 'Adresse' },
    ] },
    completude: [
      { cle: 'denomination', message: 'Dénomination manquante' }, { cle: 'code', message: 'Code de la structure manquant' },
      { cle: 'etablissement', message: 'Établissement manquant' }, { cle: 'universite', message: 'Université manquante' },
      { cle: 'chef', message: 'Chef de la structure non désigné' },
    ],
    unite: ['fiche d’identité', 'fiches d’identité'],
  },
  {
    code: 'F2', titre: 'Résumé', titreCourt: 'Résumé', groupe: 'structure', icone: 'file',
    aide: 'Trois paragraphes de 500 caractères au plus : historique de la structure, thématiques de recherche et bilan de l’année.',
    disposition: 'form', source: saisie,
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'historique', label: 'Historique' }, { key: 'thematiques', label: 'Thématiques de recherche' }, { key: 'bilan', label: 'Bilan de l’année' },
    ] },
    completude: [
      { cle: 'historique', message: 'Historique à rédiger' }, { cle: 'thematiques', message: 'Thématiques à rédiger' }, { cle: 'bilan', message: 'Bilan à rédiger' },
    ],
    unite: ['résumé', 'résumés'],
  },
  {
    code: 'F3', titre: 'Enseignants-chercheurs', titreCourt: 'Enseignants-chercheurs', groupe: 'effectifs', icone: 'users',
    aide: 'Membres permanents en activité au 31 décembre, répartis en corps A (professeurs, maîtres de conférences, maîtres technologues) et corps B.',
    disposition: 'table', source: site('chercheurs', 'Chercheurs', '/admin/chercheurs', 'Chercheurs actifs au 31/12'), importType: 'chercheurs',
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'nom', label: 'Nom et prénom', width: 'lg' }, { key: 'grade', label: 'Grade', width: 'md' }, { key: 'corps', label: 'Corps', width: 'xs' },
      { key: 'etablissement', label: 'Établissement', width: 'md' }, { key: 'universite', label: 'Université', width: 'md' },
    ] },
    completude: [{ cle: 'grade', message: 'Grade manquant' }, { cle: 'etablissement', message: 'Établissement manquant' }, { cle: 'universite', message: 'Université manquante' }],
    unite: ['enseignant-chercheur', 'enseignants-chercheurs'],
  },
  {
    code: 'F4', titre: 'Doctorants', titreCourt: 'Doctorants', groupe: 'effectifs', icone: 'cap',
    aide: 'Doctorants inscrits au plus tard le 31 décembre et non soutenus avant le 1er janvier de l’année.',
    disposition: 'table', source: site('doctorants', 'Doctorants', '/admin/doctorants', 'Inscrits pendant l’année'), importType: 'doctorants',
    colonnes: { origine: 'rapport-2025', liste: [
      { key: 'nom', label: 'Nom et prénom', width: 'lg' }, { key: 'cin', label: 'CIN', kind: 'cin', width: 'sm' },
      { key: 'etablissement', label: 'Établissement', width: 'md' }, { key: 'universite', label: 'Université', width: 'md' },
    ] },
    completude: [{ cle: 'cin', message: 'CIN manquant ou invalide' }, { cle: 'etablissement', message: 'Établissement manquant' }, { cle: 'universite', message: 'Université manquante' }],
    unite: ['doctorant', 'doctorants'],
  },
  {
    code: 'F5', titre: 'Cadres équivalents assistant', titreCourt: 'Cadres', groupe: 'effectifs', icone: 'briefcase',
    aide: 'Ingénieurs et techniciens équivalents assistant, en poste au 31 décembre.',
    disposition: 'table', source: site('cadres', 'Cadres équivalents assistant', '/admin/cadres', 'En poste au 31/12'), importType: 'cadres',
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'nom', label: 'Nom et prénom', width: 'lg' }, { key: 'cin', label: 'CIN', kind: 'cin', width: 'sm' }, { key: 'grade', label: 'Grade', width: 'md' },
      { key: 'etablissement', label: 'Établissement', width: 'md' }, { key: 'recrutement', label: 'Date de recrutement', kind: 'date', width: 'sm' },
    ] },
    completude: [{ cle: 'cin', message: 'CIN manquant ou invalide' }, { cle: 'grade', message: 'Grade manquant' }, { cle: 'etablissement', message: 'Établissement manquant' }],
    unite: ['cadre', 'cadres'],
  },
  {
    code: 'F6', titre: 'Étudiants en mastère', titreCourt: 'Mastériens', groupe: 'effectifs', icone: 'book',
    aide: 'Étudiants en mastère de recherche encadrés au laboratoire, inscrits pendant l’année.',
    disposition: 'table', source: site('masteriens', 'Mastériens', '/admin/masteriens', 'Inscrits pendant l’année'), importType: 'masteriens',
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'nom', label: 'Nom et prénom', width: 'lg' }, { key: 'cin', label: 'CIN', kind: 'cin', width: 'sm' },
      { key: 'etablissement', label: 'Établissement', width: 'md' }, { key: 'universite', label: 'Université', width: 'md' }, { key: 'encadrant', label: 'Encadrant', width: 'md' },
    ] },
    completude: [{ cle: 'cin', message: 'CIN manquant ou invalide' }, { cle: 'etablissement', message: 'Établissement manquant' }, { cle: 'encadrant', message: 'Encadrant manquant' }],
    unite: ['mastérien', 'mastériens'],
  },
  {
    code: 'F12', titre: 'Habilitations', titreCourt: 'Habilitations', groupe: 'effectifs', icone: 'award',
    aide: 'Habilitations universitaires et agrégations obtenues pendant l’année par des membres du laboratoire.',
    disposition: 'table', source: saisie,
    colonnes: { origine: 'cahier-des-charges', liste: [
      { key: 'chercheur', label: 'Nom et prénom', width: 'lg' }, { key: 'type', label: 'Type', width: 'md' },
      { key: 'date', label: 'Date', kind: 'date', width: 'sm' }, { key: 'etablissement', label: 'Établissement', width: 'md' },
    ] },
    formulaire: {
      sections: [
        { key: 'qui', title: 'Chercheur', help: 'Membre du laboratoire qui a obtenu l’habilitation ou l’agrégation.' },
        { key: 'quoi', title: 'Habilitation', help: 'Nature, date et établissement de délivrance.' },
      ],
      champs: [
        { key: 'chercheur', label: 'Chercheur', kind: 'select', list: 'chercheurs', section: 'qui', required: true, full: true },
        { key: 'type', label: 'Type', kind: 'select', list: 'typeHabilitation', section: 'quoi', required: true },
        { key: 'date', label: 'Date d’obtention', kind: 'date', section: 'quoi', required: true, hint: 'Date du jury ou de l’arrêté.' },
        { key: 'etablissement', label: 'Établissement', kind: 'select', list: 'etablissements', section: 'quoi', required: true, full: true, hint: 'Établissement qui a délivré l’habilitation.' },
      ],
    },
    completude: [{ cle: 'chercheur', message: 'Chercheur manquant' }, { cle: 'type', message: 'Type manquant' }, { cle: 'date', message: 'Date manquante' }, { cle: 'etablissement', message: 'Établissement manquant' }],
    unite: ['habilitation', 'habilitations'],
  },
  {
    code: 'F7', titre: 'Publications impactées et indexées', titreCourt: 'Publications indexées', groupe: 'production', icone: 'file',
    aide: 'Articles parus dans l’année dans des revues indexées, avec leur indexation.',
    disposition: 'table', source: site('publications', 'Publications', '/admin/publications', 'Articles de revue indexée parus dans l’année'), importType: 'publications',
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'auteurs', label: 'Auteurs', kind: 'persons', width: 'md' }, { key: 'titre', label: 'Titre', width: 'lg' }, { key: 'revue', label: 'Revue', width: 'md' },
      { key: 'annee', label: 'Année', kind: 'year', width: 'xs' }, { key: 'indexation', label: 'Indexation', width: 'sm' }, { key: 'doi', label: 'DOI', width: 'sm' },
    ] },
    completude: [{ cle: 'revue', message: 'Revue manquante' }, { cle: 'indexation', message: 'Indexation à préciser' }, { cle: 'doi', message: 'DOI manquant' }],
    unite: ['publication', 'publications'],
  },
  {
    code: 'F8', titre: 'Ouvrages', titreCourt: 'Ouvrages', groupe: 'production', icone: 'book',
    aide: 'Ouvrages publiés dans l’année par des membres du laboratoire.',
    disposition: 'table', source: saisie,
    colonnes: { origine: 'cahier-des-charges', liste: [
      { key: 'titre', label: 'Titre', width: 'lg' }, { key: 'auteurs', label: 'Auteurs', kind: 'persons', width: 'md' }, { key: 'editeur', label: 'Éditeur', width: 'md' },
      { key: 'edition', label: 'Édition', width: 'sm' }, { key: 'annee', label: 'Année', kind: 'year', width: 'xs' }, { key: 'isbn', label: 'ISBN', width: 'sm' },
    ] },
    formulaire: {
      sections: [
        { key: 'ouvrage', title: 'Ouvrage', help: 'Titre et auteurs, membres du laboratoire ou extérieurs.' },
        { key: 'edition', title: 'Édition', help: 'Informations de l’éditeur, telles qu’imprimées dans l’ouvrage.' },
      ],
      champs: [
        { key: 'titre', label: 'Titre', kind: 'text', section: 'ouvrage', required: true, full: true },
        { key: 'auteurs', label: 'Auteurs', kind: 'persons', section: 'ouvrage', required: true, full: true, hint: 'Séparez les noms par des virgules ; les membres du laboratoire sont reconnus par leur nom.' },
        { key: 'editeur', label: 'Éditeur', kind: 'text', section: 'edition', required: true },
        { key: 'edition', label: 'Édition', kind: 'text', section: 'edition', placeholder: '1re édition', hint: 'Numéro d’édition (1re, 2e…), s’il est indiqué.' },
        { key: 'annee', label: 'Année', kind: 'year', section: 'edition', required: true },
        { key: 'isbn', label: 'ISBN', kind: 'text', section: 'edition', required: true, placeholder: '978-…', hint: 'ISBN à 10 ou 13 chiffres, avec ou sans tirets.' },
      ],
    },
    completude: [{ cle: 'titre', message: 'Titre manquant' }, { cle: 'auteurs', message: 'Auteurs manquants' }, { cle: 'editeur', message: 'Éditeur manquant' }, { cle: 'annee', message: 'Année manquante' }, { cle: 'isbn', message: 'ISBN manquant' }],
    unite: ['ouvrage', 'ouvrages'],
  },
  {
    code: 'F9', titre: 'Chapitres d’ouvrage', titreCourt: 'Chapitres', groupe: 'production', icone: 'book',
    aide: 'Chapitres d’ouvrage parus dans l’année, repris des publications de type « chapitre ».',
    disposition: 'table', source: site('publications', 'Publications', '/admin/publications', 'Chapitres parus dans l’année'), importType: 'publications',
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'auteurs', label: 'Auteurs', kind: 'persons', width: 'md' }, { key: 'titre', label: 'Titre du chapitre', width: 'lg' },
      { key: 'ouvrage', label: 'Ouvrage', width: 'md' }, { key: 'editeur', label: 'Éditeur', width: 'sm' }, { key: 'annee', label: 'Année', kind: 'year', width: 'xs' },
    ] },
    completude: [{ cle: 'ouvrage', message: 'Ouvrage manquant' }, { cle: 'editeur', message: 'Éditeur manquant' }],
    unite: ['chapitre', 'chapitres'],
  },
  {
    code: 'F10', titre: 'Brevets', titreCourt: 'Brevets', groupe: 'production', icone: 'shield',
    aide: 'Brevets déposés, publiés ou délivrés pendant l’année.',
    disposition: 'table', source: saisie,
    colonnes: { origine: 'cahier-des-charges', liste: [
      { key: 'titre', label: 'Titre', width: 'lg' }, { key: 'inventeurs', label: 'Inventeurs', kind: 'persons', width: 'md' }, { key: 'numero', label: 'Numéro de dépôt', width: 'sm' },
      { key: 'date', label: 'Date', kind: 'date', width: 'sm' }, { key: 'office', label: 'Office', width: 'sm' }, { key: 'statut', label: 'Statut', width: 'sm' },
    ] },
    formulaire: {
      sections: [
        { key: 'invention', title: 'Invention', help: 'Titre du brevet et inventeurs.' },
        { key: 'depot', title: 'Dépôt', help: 'Office de propriété industrielle, numéro et date.' },
      ],
      champs: [
        { key: 'titre', label: 'Titre', kind: 'text', section: 'invention', required: true, full: true },
        { key: 'inventeurs', label: 'Inventeurs', kind: 'persons', section: 'invention', required: true, full: true, hint: 'Séparez les noms par des virgules.' },
        { key: 'office', label: 'Office', kind: 'select', list: 'officeBrevet', section: 'depot', required: true, hint: 'INNORPI pour un dépôt en Tunisie, OMPI pour une demande internationale (PCT).' },
        { key: 'numero', label: 'Numéro de dépôt', kind: 'text', section: 'depot', required: true },
        { key: 'date', label: 'Date de dépôt', kind: 'date', section: 'depot', required: true },
        { key: 'statut', label: 'Statut', kind: 'select', list: 'statutBrevet', section: 'depot', required: true },
      ],
    },
    completude: [{ cle: 'titre', message: 'Titre manquant' }, { cle: 'inventeurs', message: 'Inventeurs manquants' }, { cle: 'numero', message: 'Numéro de dépôt manquant' }, { cle: 'date', message: 'Date manquante' }, { cle: 'office', message: 'Office manquant' }],
    unite: ['brevet', 'brevets'],
  },
  {
    code: 'F11', titre: 'Obtentions végétales', titreCourt: 'Obtentions végétales', groupe: 'production', icone: 'globe',
    aide: 'Certificats d’obtention végétale enregistrés pendant l’année.',
    disposition: 'table', source: saisie,
    colonnes: { origine: 'cahier-des-charges', liste: [
      { key: 'denomination', label: 'Dénomination', width: 'lg' }, { key: 'espece', label: 'Espèce', width: 'md' }, { key: 'obtenteurs', label: 'Obtenteurs', kind: 'persons', width: 'md' },
      { key: 'numero', label: 'Numéro', width: 'sm' }, { key: 'date', label: 'Date', kind: 'date', width: 'sm' },
    ] },
    formulaire: {
      sections: [
        { key: 'variete', title: 'Variété', help: 'Dénomination de la variété et espèce.' },
        { key: 'certificat', title: 'Certificat', help: 'Obtenteurs, numéro et date d’enregistrement.' },
      ],
      champs: [
        { key: 'denomination', label: 'Dénomination', kind: 'text', section: 'variete', required: true },
        { key: 'espece', label: 'Espèce', kind: 'text', section: 'variete', required: true },
        { key: 'obtenteurs', label: 'Obtenteurs', kind: 'persons', section: 'certificat', required: true, full: true, hint: 'Séparez les noms par des virgules.' },
        { key: 'numero', label: 'Numéro', kind: 'text', section: 'certificat', required: true },
        { key: 'date', label: 'Date', kind: 'date', section: 'certificat', required: true },
      ],
    },
    completude: [{ cle: 'denomination', message: 'Dénomination manquante' }, { cle: 'espece', message: 'Espèce manquante' }, { cle: 'numero', message: 'Numéro manquant' }, { cle: 'date', message: 'Date manquante' }],
    unite: ['obtention végétale', 'obtentions végétales'],
  },
  {
    code: 'F13', titre: 'Thèses soutenues', titreCourt: 'Thèses soutenues', groupe: 'formation', icone: 'cap',
    aide: 'Thèses soutenues pendant l’année : doctorants passés à « Soutenu » avec une date de soutenance dans l’année.',
    disposition: 'table', source: site('doctorants', 'Doctorants', '/admin/doctorants', 'Soutenus pendant l’année'),
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'nom', label: 'Nom et prénom', width: 'md' }, { key: 'sujet', label: 'Sujet de thèse', width: 'lg' }, { key: 'directeurs', label: 'Directeur(s)', kind: 'persons', width: 'md' },
      { key: 'soutenance', label: 'Date de soutenance', kind: 'date', width: 'sm' }, { key: 'etablissement', label: 'Établissement', width: 'md' },
    ] },
    completude: [{ cle: 'directeurs', message: 'Directeur manquant' }, { cle: 'soutenance', message: 'Date de soutenance manquante' }, { cle: 'etablissement', message: 'Établissement manquant' }],
    unite: ['thèse', 'thèses'],
  },
  {
    code: 'F14', titre: 'Mastères soutenus', titreCourt: 'Mastères soutenus', groupe: 'formation', icone: 'award',
    aide: 'Mémoires de mastère soutenus pendant l’année : mastériens passés à « Diplômé ».',
    disposition: 'table', source: site('masteriens', 'Mastériens', '/admin/masteriens', 'Diplômés pendant l’année'),
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'nom', label: 'Nom et prénom', width: 'md' }, { key: 'sujet', label: 'Sujet du mémoire', width: 'lg' }, { key: 'encadrant', label: 'Encadrant', width: 'md' },
      { key: 'soutenance', label: 'Date de soutenance', kind: 'date', width: 'sm' }, { key: 'etablissement', label: 'Établissement', width: 'md' },
    ] },
    completude: [{ cle: 'encadrant', message: 'Encadrant manquant' }, { cle: 'soutenance', message: 'Date de soutenance manquante' }],
    unite: ['mastère', 'mastères'],
  },
  {
    code: 'F15', titre: 'Séminaires et journées organisés', titreCourt: 'Séminaires et journées', groupe: 'ouverture', icone: 'calendar',
    aide: 'Séminaires, journées, conférences et ateliers organisés par le laboratoire pendant l’année (soutenances exclues).',
    disposition: 'table', source: site('evenements', 'Événements', '/admin/evenements', 'Organisés par le laboratoire pendant l’année'), importType: 'evenements',
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'intitule', label: 'Intitulé', width: 'lg' }, { key: 'type', label: 'Type', width: 'sm' },
      { key: 'date', label: 'Date', kind: 'date', width: 'sm' }, { key: 'lieu', label: 'Lieu', width: 'md' },
    ] },
    completude: [{ cle: 'date', message: 'Date manquante' }, { cle: 'lieu', message: 'Lieu manquant' }],
    unite: ['événement', 'événements'],
  },
  {
    code: 'F16', titre: 'Conventions', titreCourt: 'Conventions', groupe: 'ouverture', icone: 'briefcase',
    aide: 'Conventions et accords en vigueur pendant l’année, avec le document signé.',
    disposition: 'table', source: saisie,
    colonnes: { origine: 'cahier-des-charges', liste: [
      { key: 'annee', label: 'Année', kind: 'year', width: 'xs' }, { key: 'reference', label: 'Référence', width: 'sm' }, { key: 'type', label: 'Type', width: 'sm' },
      { key: 'partenaire', label: 'Partenaire', width: 'md' }, { key: 'pays', label: 'Pays', width: 'sm' }, { key: 'objet', label: 'Objet', width: 'lg' },
      { key: 'debut', label: 'Début', kind: 'date', width: 'sm' }, { key: 'fin', label: 'Fin', kind: 'date', width: 'sm' }, { key: 'fichier', label: 'Convention', kind: 'file', width: 'sm' },
    ] },
    formulaire: {
      sections: [
        { key: 'convention', title: 'Convention', help: 'Référence, nature et objet de l’accord.' },
        { key: 'partenaire', title: 'Partenaire', help: 'Organisme signataire avec le laboratoire.' },
        { key: 'duree', title: 'Durée et document', help: 'Période de validité et convention signée (PDF).' },
      ],
      champs: [
        { key: 'annee', label: 'Année de signature', kind: 'year', section: 'convention', required: true },
        { key: 'reference', label: 'Référence', kind: 'text', section: 'convention', required: true, hint: 'Numéro attribué par l’université ou le ministère.' },
        { key: 'type', label: 'Type', kind: 'select', list: 'typeConvention', section: 'convention', required: true },
        { key: 'objet', label: 'Objet', kind: 'long', section: 'convention', required: true, full: true },
        { key: 'partenaire', label: 'Partenaire', kind: 'text', section: 'partenaire', required: true },
        { key: 'pays', label: 'Pays', kind: 'text', section: 'partenaire', required: true },
        { key: 'debut', label: 'Date de début', kind: 'date', section: 'duree', required: true },
        { key: 'fin', label: 'Date de fin', kind: 'date', section: 'duree', hint: 'À laisser vide pour une convention sans terme.' },
        { key: 'fichier', label: 'Convention signée (PDF)', kind: 'file', section: 'duree', required: true, full: true, hint: 'PDF de 10 Mo au plus.' },
      ],
    },
    completude: [
      { cle: 'reference', message: 'Référence manquante' }, { cle: 'type', message: 'Type manquant' }, { cle: 'partenaire', message: 'Partenaire manquant' },
      { cle: 'pays', message: 'Pays manquant' }, { cle: 'objet', message: 'Objet manquant' }, { cle: 'debut', message: 'Date de début manquante' }, { cle: 'fichier', message: 'Convention signée manquante' },
    ],
    unite: ['convention', 'conventions'],
  },
  {
    code: 'F17', titre: 'Projets', titreCourt: 'Projets', groupe: 'ouverture', icone: 'flask',
    aide: 'Projets de recherche en cours pendant l’année, nationaux ou internationaux.',
    disposition: 'table', source: site('projets', 'Projets', '/admin/projets', 'En cours pendant l’année'), importType: 'projets',
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'intitule', label: 'Intitulé', width: 'lg' }, { key: 'acronyme', label: 'Acronyme', width: 'sm' }, { key: 'coordinateur', label: 'Coordinateur', width: 'md' },
      { key: 'financement', label: 'Financement', width: 'md' }, { key: 'debut', label: 'Début', kind: 'date', width: 'sm' }, { key: 'fin', label: 'Fin', kind: 'date', width: 'sm' },
    ] },
    completude: [{ cle: 'coordinateur', message: 'Coordinateur manquant' }, { cle: 'financement', message: 'Financement manquant' }, { cle: 'debut', message: 'Date de début manquante' }],
    unite: ['projet', 'projets'],
  },
  {
    code: 'F18', titre: 'Budget', titreCourt: 'Budget', groupe: 'budget', icone: 'chart',
    aide: 'Crédits alloués et engagés par rubrique budgétaire, arrêtés à la date fixée par la campagne. Montants en dinars.',
    disposition: 'form', source: saisie,
    colonnes: { origine: 'a-confirmer', liste: [
      { key: 'rubrique', label: 'Rubrique budgétaire' }, { key: 'alloue', label: 'Crédits alloués (TND)', kind: 'money' },
      { key: 'engage', label: 'Crédits engagés (TND)', kind: 'money' }, { key: 'reliquat', label: 'Reliquat (TND)', kind: 'money' },
    ] },
    completude: [{ cle: 'lignes', message: 'Aucune rubrique budgétaire saisie' }],
    unite: ['ligne de budget', 'lignes de budget'],
  },
];

export const SECTION_CONFIG = new Map(REPORT_SECTIONS.map(s => [s.code, s]));

/** Ordre du document transmis à la DGRS (F1 à F18). */
export const SECTION_ORDER: SectionCode[] = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'F13', 'F14', 'F15', 'F16', 'F17', 'F18'];

/** Universités publiques tunisiennes (liste de référence du champ « Université »). */
const UNIVERSITES = [
  'Université de Tunis', 'Université de Tunis El Manar', 'Université de Carthage', 'Université de la Manouba', 'Université Ez-Zitouna',
  'Université Virtuelle de Tunis', 'Université de Jendouba', 'Université de Sousse', 'Université de Monastir', 'Université de Kairouan',
  'Université de Sfax', 'Université de Gabès', 'Université de Gafsa',
];

/**
 * Listes de référence fixes. « Établissements » et « Chercheurs » sont construites à partir des données du
 * site (fiches existantes) ; `typeConvention` et `statutBrevet` sont à confirmer avec l'administration.
 */
export const REFERENCE_LISTS: Partial<Record<ReferenceList, string[]>> = {
  universites: UNIVERSITES,
  typeConvention: ['Accord-cadre', 'Coopération scientifique', 'Partenariat socio-économique', 'Projet de recherche', 'Autre'],
  officeBrevet: ['INNORPI', 'OMPI (PCT)', 'OEB', 'Autre office'],
  statutBrevet: ['Déposé', 'Publié', 'Délivré'],
  typeHabilitation: ['Habilitation universitaire', 'Agrégation'],
};

export const isLinked = (code: SectionCode) => SECTION_CONFIG.get(code)?.source.kind === 'site';

export type SummaryPart = 'I' | 'II' | 'III';

export interface SummaryLineDef {
  /** Code de la ligne dans le tableau récapitulatif du rapport. */
  code: string;
  part: SummaryPart;
  intitule: string;
  key: SummaryKey;
  /** Rubrique source : pour corriger la valeur, on corrige ses lignes. */
  section: SectionCode;
  /**
   * `rapport-2025` : code et intitulé relevés dans le modèle 2025 (cahier des charges) ;
   * `a-confirmer` : position à vérifier sur le rapport 2025 (document absent du dépôt).
   */
  origine: 'rapport-2025' | 'a-confirmer';
}

export const SUMMARY_PARTS: { key: SummaryPart; label: string }[] = [
  { key: 'I', label: 'I. Effectifs' },
  { key: 'II', label: 'II. Production scientifique et formation' },
  { key: 'III', label: 'III. Ouverture' },
];

/** Tableau récapitulatif du rapport (I-1 à III-3) : codes, intitulés et rubrique source de chaque ligne. */
export const SUMMARY_LINES: SummaryLineDef[] = [
  { code: 'I-1', part: 'I', intitule: 'Corps A', key: 'corpsA', section: 'F3', origine: 'rapport-2025' },
  { code: 'I-2', part: 'I', intitule: 'Corps B', key: 'corpsB', section: 'F3', origine: 'rapport-2025' },
  { code: 'I-3', part: 'I', intitule: 'Doctorants', key: 'doctorants', section: 'F4', origine: 'rapport-2025' },
  { code: 'I-4', part: 'I', intitule: 'Étudiants en mastère', key: 'masteriens', section: 'F6', origine: 'rapport-2025' },
  { code: 'I-5', part: 'I', intitule: 'Cadres équivalents assistant', key: 'cadres', section: 'F5', origine: 'rapport-2025' },
  { code: 'II-1', part: 'II', intitule: 'Publications impactées', key: 'publications', section: 'F7', origine: 'rapport-2025' },
  { code: 'II-2', part: 'II', intitule: 'Ouvrages', key: 'ouvrages', section: 'F8', origine: 'rapport-2025' },
  { code: 'II-3', part: 'II', intitule: 'Chapitres d’ouvrage', key: 'chapitres', section: 'F9', origine: 'rapport-2025' },
  { code: 'II-4', part: 'II', intitule: 'Brevets', key: 'brevets', section: 'F10', origine: 'a-confirmer' },
  { code: 'II-5', part: 'II', intitule: 'Obtentions végétales', key: 'obtentions', section: 'F11', origine: 'a-confirmer' },
  { code: 'II-6', part: 'II', intitule: 'Habilitations universitaires', key: 'habilitations', section: 'F12', origine: 'a-confirmer' },
  { code: 'II-7', part: 'II', intitule: 'Thèses soutenues', key: 'theses', section: 'F13', origine: 'a-confirmer' },
  { code: 'II-8', part: 'II', intitule: 'Mastères soutenus', key: 'masteres', section: 'F14', origine: 'a-confirmer' },
  { code: 'III-1', part: 'III', intitule: 'Séminaires et journées organisés', key: 'seminaires', section: 'F15', origine: 'a-confirmer' },
  { code: 'III-2', part: 'III', intitule: 'Conventions', key: 'conventions', section: 'F16', origine: 'a-confirmer' },
  { code: 'III-3', part: 'III', intitule: 'Projets de recherche', key: 'projets', section: 'F17', origine: 'a-confirmer' },
];

export const SUMMARY_LINE = new Map(SUMMARY_LINES.map(l => [l.code, l]));
