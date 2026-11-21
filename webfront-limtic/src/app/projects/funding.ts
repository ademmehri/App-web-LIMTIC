import { normalize } from '../researchers/researcher-labels';

/**
 * Logos des programmes de financement, fournis par l'équipe dans `src/assets/funding/`
 * (jamais téléchargés ni redessinés). Un fichier absent est simplement masqué.
 */
const PROGRAMME_LOGOS: { match: string; src: string; alt: string }[] = [
  { match: 'prima', src: 'assets/funding/prima.svg', alt: 'Logo du programme PRIMA' },
];

export const EU_EMBLEM = { src: 'assets/funding/ue-embleme.svg', alt: 'Emblème de l’Union européenne' };

export function programmeLogo(programme: string | null): { src: string; alt: string } | null {
  const p = normalize(programme ?? '');
  return (p && PROGRAMME_LOGOS.find(l => p.includes(l.match))) || null;
}
