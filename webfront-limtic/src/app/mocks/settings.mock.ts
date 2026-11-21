/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé seulement si `environment.useMocks` est vrai (environment.development.ts).
 * Simule GET /api/parametres, PUT /api/admin/parametres/{identite|seo} et l'envoi des fichiers.
 * Les coordonnées et réseaux viennent du jeu de la page Contact (`events.mock.ts`).
 */
import { DEFAULT_SETTINGS } from '../data/site-settings.defaults';
import { SiteIdentity, SiteLogos, SiteSeo, SettingsFile } from '../models/site-settings.model';
import { pushAudit } from './audit.mock';
import { mockSettings } from './events.mock';

const STATE: { identite: SiteIdentity; logos: SiteLogos; seo: SiteSeo; conservationMessagesMois: number } = {
  identite: {
    ...DEFAULT_SETTINGS.identite,
    presentation: 'Le LIMTIC réunit des enseignants-chercheurs et des doctorants autour de l’intelligence artificielle, de la science des données, de l’ingénierie des connaissances et du traitement d’images.',
  },
  logos: { ...DEFAULT_SETTINGS.logos },
  seo: { ...DEFAULT_SETTINGS.seo, motsCles: ['laboratoire', 'informatique', 'intelligence artificielle', 'Tunis'] },
  conservationMessagesMois: 12,
};

/** Forme publique de GET /api/parametres. */
export function mockSiteSettings() {
  return { ...structuredClone(STATE), contact: mockSettings() };
}

export function mockSaveGroup(group: 'identite' | 'seo', value: SiteIdentity | SiteSeo): void {
  if (group === 'identite') STATE.identite = { ...(value as SiteIdentity) };
  else STATE.seo = { ...(value as SiteSeo) };
  pushAudit({ action: 'MODIFICATION', entite: 'PARAMETRES', libelle: `Modification des paramètres : ${group === 'identite' ? 'identité du laboratoire' : 'référencement'}`, entiteId: 1 });
}

const KEY: Record<SettingsFile, 'clair' | 'sombre' | 'favicon' | 'image'> = {
  'logo-clair': 'clair', 'logo-sombre': 'sombre', favicon: 'favicon', partage: 'image',
};

/** L'image reste dans le navigateur (adresse locale) : aucune donnée n'est envoyée. */
export function mockUpload(type: SettingsFile, file: File): { url: string } {
  const url = URL.createObjectURL(file);
  if (type === 'partage') STATE.seo.image = url;
  else STATE.logos[KEY[type] as 'clair' | 'sombre' | 'favicon'] = url;
  return { url };
}

export function mockRemoveFile(type: SettingsFile): void {
  if (type === 'partage') STATE.seo.image = null;
  else STATE.logos[KEY[type] as 'clair' | 'sombre' | 'favicon'] = null;
}
