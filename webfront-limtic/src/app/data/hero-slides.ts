/**
 * Photographies du hero, affichées dans cet ordre.
 * `src` est le nom de base : les fichiers `${src}-1280.webp` et `${src}-1920.webp` doivent exister.
 * Détail des sources et du traitement : src/assets/images/hero/CREDITS.md
 */
export interface HeroSlide {
  src: string;
  alt: string;
  /** Légende courte, reprise dans l'étiquette des indicateurs */
  caption: string;
  credit: {
    author: string;
    authorUrl: string;
    sourceUrl: string;
    platform: 'Unsplash' | 'Pexels';
  };
}

export const HERO_SLIDES: HeroSlide[] = [
  {
    src: 'assets/images/hero/hero-1-reseau',
    alt: 'Faisceaux de câbles réseau raccordés à une baie de serveurs, éclairée en vert dans la pénombre',
    caption: 'réseaux',
    credit: {
      author: 'Tyler',
      authorUrl: 'https://unsplash.com/@tylergm',
      sourceUrl: 'https://unsplash.com/photos/OnI_TNcIv9U',
      platform: 'Unsplash',
    },
  },
  {
    src: 'assets/images/hero/hero-2-binaire',
    alt: 'Colonnes de caractères numériques verts défilant sur un écran noir',
    caption: 'données binaires',
    credit: {
      author: 'Markus Spiske',
      authorUrl: 'https://unsplash.com/@markusspiske',
      sourceUrl: 'https://unsplash.com/photos/gcgves5H_Ac',
      platform: 'Unsplash',
    },
  },
  {
    src: 'assets/images/hero/hero-3-ia',
    alt: 'Traînées de lumière verte formant une courbe continue sur fond noir, photographiées en pose longue',
    caption: 'flux d’information',
    credit: {
      author: 'David Zieglgänsberger',
      authorUrl: 'https://unsplash.com/@davidzz',
      sourceUrl: 'https://unsplash.com/photos/TRAdCCWlMsA',
      platform: 'Unsplash',
    },
  },
  {
    src: 'assets/images/hero/hero-4-donnees',
    alt: 'Façade d’un serveur aux voyants allumés, vue en contre-plongée sous un éclairage vert',
    caption: 'infrastructures de calcul',
    credit: {
      author: 'Tyler',
      authorUrl: 'https://unsplash.com/@tylergm',
      sourceUrl: 'https://unsplash.com/photos/Kqg_6JPhxRk',
      platform: 'Unsplash',
    },
  },
];
