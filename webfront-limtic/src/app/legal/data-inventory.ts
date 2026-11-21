import { RetentionKey } from '../models/legal.model';

/**
 * Données réellement traitées par le site, relevées dans le code (front et back).
 * À tenir à jour à chaque nouvelle collecte : ce tableau est affiché dans la politique de confidentialité.
 * - formulaire de contact : contact-form (nom, e-mail, téléphone, objet, axe, message, consentement) ;
 * - comptes : authentification JWT, mots de passe hachés (BCrypt, SecurityConfig) ;
 * - membres : fiches chercheurs, doctorants, mastériens, cadres (CIN réservé à l'administration) ;
 * - journal d'audit : action, auteur, date, adresse IP, navigateur et système (administrateur seulement) ;
 * - assistant : messages gardés en mémoire du serveur le temps de la conversation (ChatService) ;
 * - stockage local du navigateur : session, langue, recherches récentes, préférences de l'administration.
 */
export type RetentionSource = { kind: 'messages' } | { kind: 'complement'; key: RetentionKey } | { kind: 'fixed'; text: string };

export interface DataRow {
  donnee: string;
  detail: string;
  pourquoi: string;
  base: string;
  duree: RetentionSource;
  acces: string;
}

export const DATA_INVENTORY: DataRow[] = [
  {
    donnee: 'Formulaire de contact',
    detail: 'Nom, adresse e-mail, téléphone (facultatif), objet, axe concerné (facultatif), message.',
    pourquoi: 'Répondre à votre demande.',
    base: 'Votre consentement (case à cocher du formulaire).',
    duree: { kind: 'messages' },
    acces: 'Administration et direction du laboratoire.',
  },
  {
    donnee: 'Comptes de l’espace d’administration',
    detail: 'Nom, prénom, adresse e-mail, rôle ; mot de passe enregistré sous forme hachée, jamais en clair.',
    pourquoi: 'Se connecter et attribuer les droits de chacun.',
    base: 'Nécessaire à l’utilisation de l’espace d’administration.',
    duree: { kind: 'complement', key: 'comptes' },
    acces: 'Administrateurs du site.',
  },
  {
    donnee: 'Fiches des membres',
    detail: 'Identité, grade, établissement, axes, publications, encadrements ; numéro de CIN pour le rapport d’activité.',
    pourquoi: 'Présenter les membres du laboratoire et établir le rapport d’activité ministériel.',
    base: 'Missions du laboratoire (annuaire et rapport d’activité).',
    duree: { kind: 'complement', key: 'membres' },
    acces: 'Public pour les informations de profil ; le CIN est réservé à l’administration et n’est jamais publié.',
  },
  {
    donnee: 'Journal d’audit',
    detail: 'Actions effectuées dans l’administration (création, modification, suppression), auteur, date, adresse IP, navigateur.',
    pourquoi: 'Sécurité et traçabilité des modifications.',
    base: 'Sécurité du site.',
    duree: { kind: 'complement', key: 'journal' },
    acces: 'Administration et direction ; l’adresse IP et le navigateur sont visibles par l’administrateur seulement.',
  },
  {
    donnee: 'Assistant du site',
    detail: 'Questions posées à l’assistant et réponses.',
    pourquoi: 'Répondre à vos questions sur le laboratoire.',
    base: 'Votre utilisation de l’assistant.',
    duree: { kind: 'fixed', text: 'Le temps de la conversation, en mémoire du serveur ; rien n’est enregistré.' },
    acces: 'Traitement automatique sur le serveur du laboratoire.',
  },
  {
    donnee: 'Données techniques',
    detail: 'Jeton de connexion (espace d’administration), preuve anti-robot du formulaire de contact, langue choisie, recherches récentes.',
    pourquoi: 'Faire fonctionner le site.',
    base: 'Strictement nécessaire au fonctionnement.',
    duree: { kind: 'fixed', text: 'Dans votre navigateur, jusqu’à la déconnexion ou l’effacement par vos soins.' },
    acces: 'Vous seul (stockage local de votre navigateur).',
  },
];

export const RETENTION_LABEL: Record<RetentionKey, string> = {
  comptes: 'Comptes de l’administration',
  membres: 'Fiches des membres',
  journal: 'Journal d’audit',
};
