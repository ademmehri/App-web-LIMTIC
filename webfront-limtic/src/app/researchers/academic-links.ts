import { AcademicLinks } from '../models/researcher.model';
import { IconName } from '../shared/icon/icon';

export interface AcademicLinkView {
  key: keyof AcademicLinks;
  label: string;
  href: string;
  external: boolean;
  /** Icône de trait, ou monogramme court pour les plateformes sans pictogramme générique. */
  icon: IconName | null;
  monogram: string | null;
}

const DEFS: { key: keyof AcademicLinks; label: string; icon: IconName | null; monogram: string | null }[] = [
  { key: 'googleScholar', label: 'Google Scholar', icon: 'cap',  monogram: null },
  { key: 'orcid',         label: 'ORCID',          icon: null,   monogram: 'iD' },
  { key: 'researchGate',  label: 'ResearchGate',   icon: null,   monogram: 'RG' },
  { key: 'linkedin',      label: 'LinkedIn',       icon: null,   monogram: 'in' },
  { key: 'email',         label: 'E-mail',         icon: 'mail', monogram: null },
];

/** Liens renseignés uniquement, dans un ordre fixe. */
export function academicLinks(links: AcademicLinks, keys?: (keyof AcademicLinks)[]): AcademicLinkView[] {
  return DEFS
    .filter(d => (!keys || keys.includes(d.key)) && !!links[d.key])
    .map(d => {
      const value = links[d.key] as string;
      const isMail = d.key === 'email';
      return { ...d, href: isMail ? `mailto:${value}` : value, external: !isMail };
    });
}
