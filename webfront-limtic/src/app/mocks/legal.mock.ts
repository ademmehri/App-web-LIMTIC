/**
 * JEU DE DONNÉES FICTIF — développement uniquement (`environment.useMocks`).
 * La politique de confidentialité est simulée « validée et publiée » pour tester la page publique ;
 * les mentions légales restent en brouillon pour tester le texte d'attente. Les deux contenus
 * reprennent les brouillons de départ, qui restent à faire valider par le laboratoire et l'ISI.
 */
import { LegalBundle, LegalCode, LegalComplements, LegalDocument, LegalPageUpdate } from '../models/legal.model';
import { LEGAL_DRAFTS } from '../legal/legal-drafts';
import { pushAudit } from './audit.mock';

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();

let complements: LegalComplements = {
  hebergeur: null,
  declarationInpdp: null,
  durees: { comptes: null, membres: null, journal: null },
};

const STATE: Record<LegalCode, LegalDocument> = {
  confidentialite: {
    code: 'confidentialite',
    ...LEGAL_DRAFTS.confidentialite,
    statut: 'PUBLIEE',
    dateMiseAJour: day(0),
    versions: [
      { date: day(0), resume: 'Version de démonstration (données fictives) : tableau des données, services tiers et droits.', auteur: 'Administration' },
      { date: day(-30), resume: 'Première version : formulaire de contact et espace d’administration.', auteur: 'Administration' },
    ],
  },
  'mentions-legales': {
    code: 'mentions-legales',
    ...LEGAL_DRAFTS['mentions-legales'],
    statut: 'BROUILLON',
    dateMiseAJour: null,
    versions: [],
  },
};

export function mockLegalPublic(code: LegalCode): LegalBundle {
  const page = STATE[code];
  return {
    page: page.statut === 'PUBLIEE' ? page : { ...page, contenu: '', enBref: [], introduction: '' },
    complements,
  };
}

export function mockLegalAdmin(code: LegalCode): LegalBundle {
  return { page: STATE[code], complements };
}

export function mockLegalSave(code: LegalCode, u: LegalPageUpdate): LegalDocument {
  const prev = STATE[code];
  const publish = u.statut === 'PUBLIEE';
  const now = new Date().toISOString();
  STATE[code] = {
    ...prev,
    introduction: u.introduction,
    enBref: u.enBref,
    contenu: u.contenu,
    statut: u.statut,
    dateMiseAJour: publish ? now : prev.dateMiseAJour,
    versions: publish ? [{ date: now, resume: u.resume, auteur: 'Administration' }, ...prev.versions] : prev.versions,
  };
  pushAudit({
    action: publish ? 'VALIDATION' : 'MODIFICATION', entite: 'PARAMETRES', entiteId: 1,
    libelle: `Pages légales : ${prev.titre}${publish ? ' validée et publiée' : ' (brouillon)'}`, motif: u.resume || null,
  });
  return STATE[code];
}

export function mockLegalComplements(c: LegalComplements): LegalComplements {
  complements = structuredClone(c);
  pushAudit({ action: 'MODIFICATION', entite: 'PARAMETRES', entiteId: 1, libelle: 'Pages légales : hébergeur, déclaration INPDP et durées de conservation' });
  return complements;
}
