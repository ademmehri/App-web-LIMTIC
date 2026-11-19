/**
 * Textes de l'interface regroupés par langue (préparation i18n).
 * Ajouter une clé ici, dans les DEUX langues, avant de l'utiliser dans un template.
 */
export type Lang = 'fr' | 'en';

const fr = {
  nav: {
    mainLabel: 'Navigation principale',
    home: 'Accueil LIMTIC',
    links: {
      laboratoire: 'Le laboratoire',
      axes: 'Recherche',
      chercheurs: 'Chercheurs',
      publications: 'Publications',
      projets: 'Projets',
      evenements: 'Événements',
    },
    sub: {
      presentation: 'Présentation',
      directeur: 'Mot du directeur',
      doctorants: 'Doctorants et mastériens',
    },
    searchLabel: 'Rechercher une publication',
    searchPlaceholder: 'Rechercher…',
    searchSubmit: 'Lancer la recherche',
    langLabel: 'Langue du site',
    contact: 'Contact',
    login: 'Se connecter',
    openMenu: 'Ouvrir le menu',
    closeMenu: 'Fermer le menu',
    userMenu: 'Menu du compte',
    editProfile: 'Modifier le profil',
    mySpace: 'Mon espace',
    logout: 'Déconnexion',
  },
  hero: {
    badge: 'Laboratoire de recherche — Université de Tunis El Manar',
    title: 'Recherche en Informatique, Modélisation et Traitement de l\'Information',
    subtitle:
      'Rattaché à l\'Institut Supérieur d\'Informatique (ISI), le LIMTIC réunit chercheurs et doctorants '
      + 'autour de l\'intelligence artificielle, de la science des données et de la modélisation '
      + 'des systèmes d\'information et de la connaissance.',
    ctaPrimary: 'Découvrir nos recherches',
    ctaSecondary: 'Nos chercheurs',
    figuresLabel: 'Chiffres clés du laboratoire',
    figures: {
      chercheurs: 'Chercheurs',
      publications: 'Publications',
      doctorants: 'Doctorants',
      projets: 'Projets',
    },
    figureLoading: 'Chargement…',
    figureUnavailable: 'Donnée indisponible',
    slides: {
      label: 'Photographies d\'illustration',
      goTo: (n: number, total: number, caption: string) => `Image ${n} sur ${total} : ${caption}`,
      pause: 'Mettre le diaporama en pause',
      play: 'Reprendre le diaporama',
    },
    highlight: {
      event: 'Prochain événement',
      publication: 'Dernière publication',
      seeMore: 'Voir plus',
      by: 'par',
      loading: 'Chargement du contenu à la une',
    },
  },
  partners: {
    title: 'Ils collaborent avec le LIMTIC',
    newTab: 'ouvre un nouvel onglet',
  },
  home: {
    axes: {
      eyebrow: 'Recherche',
      title: 'Nos axes de recherche',
      intro: 'Les travaux du LIMTIC s’organisent en axes thématiques, qui réunissent enseignants-chercheurs, '
        + 'doctorants et mastériens autour de projets et de publications communs.',
      seeAll: 'Voir tous les axes',
      captionOne: 'axe de recherche',
      captionMany: 'axes de recherche',
    },
    news: {
      eyebrow: 'Événements & actualités',
      title: 'Actualités du laboratoire',
      prev: 'Actualité précédente',
      next: 'Actualité suivante',
      goTo: 'Afficher l\'actualité',
      publishedBy: 'Publié par',
      error: 'Impossible de charger les actualités.',
      empty: 'Aucune actualité disponible pour le moment.',
      types: { ACTUALITY: 'Actualité', ANNOUNCEMENT: 'Annonce' } as Record<string, string>,
    },
    pubs: {
      eyebrow: 'Production scientifique',
      title: 'Publications récentes',
      seeAll: 'Toutes les publications',
      readMore: 'Lire la publication',
      error: 'Impossible de charger les publications.',
      empty: 'Aucune publication disponible pour le moment.',
    },
  },
};

export type Messages = typeof fr;

const en: Messages = {
  nav: {
    mainLabel: 'Main navigation',
    home: 'LIMTIC home',
    links: {
      laboratoire: 'The lab',
      axes: 'Research',
      chercheurs: 'Researchers',
      publications: 'Publications',
      projets: 'Projects',
      evenements: 'Events',
    },
    sub: {
      presentation: 'Overview',
      directeur: 'Director’s message',
      doctorants: 'PhD and master’s students',
    },
    searchLabel: 'Search publications',
    searchPlaceholder: 'Search…',
    searchSubmit: 'Search',
    langLabel: 'Site language',
    contact: 'Contact',
    login: 'Sign in',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    userMenu: 'Account menu',
    editProfile: 'Edit profile',
    mySpace: 'My space',
    logout: 'Sign out',
  },
  hero: {
    badge: 'Research laboratory — University of Tunis El Manar',
    title: 'Research in Computer Science, Modelling and Information Processing',
    subtitle:
      'Part of the Higher Institute of Computer Science (ISI), LIMTIC brings together researchers and '
      + 'PhD students working on artificial intelligence, data science and the modelling of '
      + 'information and knowledge systems.',
    ctaPrimary: 'Explore our research',
    ctaSecondary: 'Our researchers',
    figuresLabel: 'Key figures',
    figures: {
      chercheurs: 'Researchers',
      publications: 'Publications',
      doctorants: 'PhD students',
      projets: 'Projects',
    },
    figureLoading: 'Loading…',
    figureUnavailable: 'Data unavailable',
    slides: {
      label: 'Illustration photographs',
      goTo: (n: number, total: number, caption: string) => `Image ${n} of ${total}: ${caption}`,
      pause: 'Pause the slideshow',
      play: 'Resume the slideshow',
    },
    highlight: {
      event: 'Upcoming event',
      publication: 'Latest publication',
      seeMore: 'See more',
      by: 'by',
      loading: 'Loading featured content',
    },
  },
  partners: {
    title: 'They collaborate with LIMTIC',
    newTab: 'opens in a new tab',
  },
  home: {
    axes: {
      eyebrow: 'Research',
      title: 'Our research areas',
      intro: 'LIMTIC’s work is organised into thematic areas, bringing together faculty researchers, '
        + 'PhD and master’s students around shared projects and publications.',
      seeAll: 'See all research areas',
      captionOne: 'research area',
      captionMany: 'research areas',
    },
    news: {
      eyebrow: 'Events & news',
      title: 'Lab news',
      prev: 'Previous news item',
      next: 'Next news item',
      goTo: 'Show news item',
      publishedBy: 'Posted by',
      error: 'Unable to load news.',
      empty: 'No news available yet.',
      types: { ACTUALITY: 'News', ANNOUNCEMENT: 'Announcement' },
    },
    pubs: {
      eyebrow: 'Scientific output',
      title: 'Recent publications',
      seeAll: 'All publications',
      readMore: 'Read the publication',
      error: 'Unable to load publications.',
      empty: 'No publication available yet.',
    },
  },
};

export const MESSAGES: Record<Lang, Messages> = { fr, en };
