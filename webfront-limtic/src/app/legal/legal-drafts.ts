import { LegalCode, LegalHighlight } from '../models/legal.model';

/**
 * Brouillons de départ des pages légales. Ils décrivent ce que le site fait réellement
 * (voir `data-inventory.ts`) et restent À FAIRE VALIDER PAR LE LABORATOIRE ET L'ISI : l'administration
 * les propose dans l'onglet « Pages légales », ils ne sont jamais publiés tels quels.
 */
export interface LegalDraft {
  titre: string;
  introduction: string;
  enBref: LegalHighlight[];
  contenu: string;
}

const PRIVACY = `
<h2>Responsable du traitement</h2>
<p>Le site est édité par le [[laboratoire]]. Le laboratoire est responsable des données collectées sur ce site. Pour toute question : [[email]], [[adresse]].</p>

<h2>Données collectées</h2>
<p>Le site ne collecte que les données nécessaires à son fonctionnement et aux missions du laboratoire. Le tableau ci-dessous les présente toutes.</p>
<p>[[donnees]]</p>
<p>Les données ne sont ni vendues, ni louées, ni cédées à des tiers.</p>

<h2>Cookies et stockage local</h2>
<p>Le site n’utilise <strong>aucun cookie</strong>, aucun outil de mesure d’audience et aucune publicité. C’est pourquoi aucun bandeau de consentement n’est affiché.</p>
<p>Votre navigateur conserve seulement quelques informations dans son stockage local, effaçables à tout moment depuis ses réglages :</p>
<ul>
<li><strong>langue choisie</strong> pour l’affichage du site ;</li>
<li><strong>recherches récentes</strong> sur la page Publications ;</li>
<li>pour les membres connectés à l’espace d’administration : <strong>jeton de connexion</strong> (supprimé à la déconnexion), préférence d’affichage du menu et brouillons en cours de rédaction.</li>
</ul>

<h2>Services tiers</h2>
<h3>Carte</h3>
<p>Les cartes des pages Contact et Événements utilisent les fonds de carte d’<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. Elles se chargent lorsqu’elles apparaissent à l’écran : votre navigateur contacte alors les serveurs d’OpenStreetMap, qui reçoivent votre adresse IP.</p>
<h3>Protection anti-robot</h3>
<p>Le formulaire de contact est protégé par ALTCHA, un dispositif sans cookie servi par le serveur du laboratoire : votre navigateur résout un petit calcul, sans envoyer de données à un service extérieur.</p>
<h3>Vidéo</h3>
<p>La vidéo de présentation du laboratoire, lorsqu’elle est publiée sur YouTube, est lue en mode « confidentialité renforcée » (youtube-nocookie.com) et ne se charge qu’après un clic sur le bouton de lecture.</p>
<h3>Intelligence artificielle</h3>
<p>L’assistant du site et l’aide à la saisie des publications utilisent un modèle de langage exécuté <strong>sur le serveur du laboratoire</strong> (Ollama). Aucune donnée n’est envoyée à un service d’intelligence artificielle extérieur.</p>
<h3>Hébergement</h3>
<p>Le site est hébergé par [[hebergeur]].</p>
<p>Les polices de caractères sont servies par le site lui-même : aucun service de polices extérieur n’est appelé.</p>

<h2>Vos droits</h2>
<p>Vous pouvez demander l’accès aux données qui vous concernent, leur rectification, leur suppression, ou vous opposer à leur traitement.</p>
<ol>
<li>Écrivez au laboratoire depuis la page Contact (objet « Données personnelles ») ou à [[email]].</li>
<li>Précisez votre demande et les données concernées ; une pièce d’identité peut vous être demandée pour vérifier que la demande vient bien de vous.</li>
<li>Le laboratoire vous répond dans les meilleurs délais.</li>
</ol>

<h2>Cadre légal</h2>
<p>En Tunisie, la protection des données à caractère personnel est régie par la loi organique n° 2004-63 du 27 juillet 2004, sous le contrôle de l’Instance nationale de protection des données personnelles (INPDP).</p>
<p>Déclaration auprès de l’INPDP : [[declaration-inpdp]].</p>

<h2>Sécurité</h2>
<ul>
<li>L’espace d’administration est réservé aux comptes autorisés ; chacun n’accède qu’aux fonctions de son rôle.</li>
<li>Les mots de passe sont enregistrés sous forme hachée, jamais en clair.</li>
<li>Le numéro de CIN des membres n’est visible que par l’administration et apparaît masqué dans le journal d’audit.</li>
<li>En production, les échanges avec le site sont chiffrés (HTTPS).</li>
</ul>

<h2>Modifications de cette politique</h2>
<p>Cette politique peut évoluer, par exemple lors de l’ajout d’une fonction au site. La date de dernière mise à jour figure en haut de la page et l’historique des versions en bas.</p>
`;

const MENTIONS = `
<h2>Éditeur du site</h2>
<p>[[laboratoire]]</p>
<p>Adresse : [[adresse]]. E-mail : [[email]].</p>

<h2>Directeur de la publication</h2>
<p>[[directeur]], directeur du laboratoire.</p>

<h2>Hébergement</h2>
<p>[[hebergeur]]</p>

<h2>Propriété intellectuelle</h2>
<p>Les textes, photographies et documents publiés sur ce site appartiennent au laboratoire ou à leurs auteurs. Toute reproduction doit être autorisée et mentionner la source.</p>
<p>Les logos des établissements partenaires et des tutelles, ceux des programmes de financement et l’emblème de l’Union européenne sont la propriété de leurs détenteurs ; ils sont utilisés pour signaler les collaborations et les financements.</p>

<h2>Crédits</h2>
<p>Les auteurs des photographies d’illustration, la cartographie et les logiciels libres utilisés sont présentés sur la page <a href="/credits">Crédits</a>.</p>

<h2>Réalisation du site</h2>
<p>Le site a été conçu et réalisé par une équipe d’étudiants de l’Institut Supérieur d’Informatique (ISI).</p>
`;

export const LEGAL_DRAFTS: Record<LegalCode, LegalDraft> = {
  confidentialite: {
    titre: 'Politique de confidentialité',
    introduction: 'Les données que le site du laboratoire collecte, pourquoi, combien de temps elles sont gardées et comment exercer vos droits.',
    enBref: [
      { icone: 'ban', texte: 'Nous ne vendons aucune donnée.' },
      { icone: 'check', texte: 'Uniquement les données nécessaires.' },
      { icone: 'eyeOff', texte: 'Ni cookie, ni suivi publicitaire, ni mesure d’audience.' },
      { icone: 'trash', texte: 'Vous pouvez demander la suppression de vos données.' },
    ],
    contenu: PRIVACY.trim(),
  },
  'mentions-legales': {
    titre: 'Mentions légales',
    introduction: 'Qui édite ce site, qui l’héberge et à qui appartiennent ses contenus.',
    enBref: [
      { icone: 'building', texte: 'Site du laboratoire, rattaché à l’ISI et à l’Université de Tunis El Manar.' },
      { icone: 'user', texte: 'Directeur de la publication : le directeur du laboratoire.' },
      { icone: 'globe', texte: 'Hébergement : [[hebergeur]].' },
      { icone: 'file', texte: 'Les logos des partenaires appartiennent à leurs détenteurs.' },
    ],
    contenu: MENTIONS.trim(),
  },
};

export const LEGAL_TITLES: Record<LegalCode, string> = {
  confidentialite: LEGAL_DRAFTS.confidentialite.titre,
  'mentions-legales': LEGAL_DRAFTS['mentions-legales'].titre,
};
