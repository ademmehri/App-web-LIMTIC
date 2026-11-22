import { SectionCode } from '../models/report.model';
import { GradeCode } from '../models/researcher.model';
import { SECTION_CONFIG } from './report-sections.config';
import { validCin } from './campaign-rules';

/**
 * Cellules du tableau du rapport à partir des fiches du site (une donnée n'est saisie qu'une fois) et
 * informations manquantes d'une ligne (`completude` de la configuration). Fonctions pures : le serveur
 * construit les mêmes cellules (docs/backend-todo.md, Y-19).
 */
export type Cells = Record<string, string | null>;

const GRADE_LABEL: Record<GradeCode, string> = {
  PR: 'Professeur', MC: 'Maître de conférences', MT: 'Maître technologue', MA: 'Maître assistant', TE: 'Technologue', AS: 'Assistant',
};
const EVENT_TYPE: Record<string, string> = { CONFERENCE: 'Conférence', SEMINAIRE: 'Séminaire', JOURNEE: 'Journée scientifique', ATELIER: 'Atelier', SOUTENANCE: 'Soutenance' };

const name = (p: { prenom: string; nom: string } | null | undefined) => (p ? `${p.prenom} ${p.nom}`.trim() || null : null);
const names = (l: { prenom: string; nom: string }[]) => (l.length ? l.map(p => name(p)).join(', ') : null);
const text = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Corps A : PR, MC, MT ; corps B : MA, TE, AS. */
export const corpsOf = (g: GradeCode | null | undefined) => (!g ? null : g === 'PR' || g === 'MC' || g === 'MT' ? 'A' : 'B');

/**
 * Établissement et université. Sans champ `universite` sur la fiche, l'université n'est lue que si
 * l'établissement la nomme explicitement (« ISI, Université de Tunis El Manar ») ; jamais devinée.
 */
export function placeOf(etablissement: string | null | undefined, universite?: string | null): { etablissement: string | null; universite: string | null } {
  const e = text(etablissement);
  if (text(universite)) return { etablissement: e, universite: text(universite) };
  const m = e?.match(/^(.*?),\s*(Université\s.*)$/);
  return m ? { etablissement: m[1].trim(), universite: m[2].trim() } : { etablissement: e, universite: null };
}

export interface PersonSource { prenom: string; nom: string }

export function cellsChercheur(p: PersonSource & { grade: GradeCode | null; etablissement?: string | null; universite?: string | null }): Cells {
  return { nom: name(p), grade: p.grade ? GRADE_LABEL[p.grade] : null, corps: corpsOf(p.grade), ...placeOf(p.etablissement, p.universite) };
}

export function cellsDoctorant(d: PersonSource & { cin: string | null; etablissement: string | null; universite?: string | null }): Cells {
  return { nom: name(d), cin: text(d.cin), ...placeOf(d.etablissement, d.universite) };
}

export function cellsCadre(c: PersonSource & { cin: string | null; grade: string | null; etablissement: string | null; dateRecrutement: string | null }): Cells {
  return { nom: name(c), cin: text(c.cin), grade: text(c.grade), etablissement: placeOf(c.etablissement).etablissement, recrutement: c.dateRecrutement };
}

export function cellsMasterien(m: PersonSource & { cin: string | null; etablissement: string | null; universite?: string | null; encadrant: PersonSource | null }): Cells {
  return { nom: name(m), cin: text(m.cin), ...placeOf(m.etablissement, m.universite), encadrant: name(m.encadrant) };
}

export interface PublicationSource {
  titre: string;
  date: string;
  venue: string | null;
  doi: string | null;
  editeur?: string | null;
  classement: { systeme: string; niveau: string } | null;
  auteurs: PersonSource[];
}

export function cellsPublication(p: PublicationSource): Cells {
  return {
    auteurs: names(p.auteurs), titre: text(p.titre), revue: text(p.venue), annee: p.date.slice(0, 4),
    indexation: p.classement?.systeme === 'SJR' ? `Scimago (SJR ${p.classement.niveau})` : null, doi: text(p.doi),
  };
}

export function cellsChapitre(p: PublicationSource): Cells {
  return { auteurs: names(p.auteurs), titre: text(p.titre), ouvrage: text(p.venue), editeur: text(p.editeur), annee: p.date.slice(0, 4) };
}

export function cellsThese(d: PersonSource & { sujet: string; directeurs: PersonSource[]; dateSoutenance: string | null; etablissement: string | null }): Cells {
  return { nom: name(d), sujet: text(d.sujet), directeurs: names(d.directeurs), soutenance: d.dateSoutenance, etablissement: placeOf(d.etablissement).etablissement };
}

export function cellsMastere(m: PersonSource & { sujet: string; encadrant: PersonSource | null; dateSoutenance: string | null; etablissement: string | null }): Cells {
  return { nom: name(m), sujet: text(m.sujet), encadrant: name(m.encadrant), soutenance: m.dateSoutenance, etablissement: placeOf(m.etablissement).etablissement };
}

export function cellsEvenement(e: { titre: string; type: string; debut: string; lieu: string | null }): Cells {
  return { intitule: text(e.titre), type: EVENT_TYPE[e.type] ?? e.type, date: e.debut.slice(0, 10), lieu: text(e.lieu) };
}

export function cellsProjet(p: { titre: string; acronyme: string | null; coordinateur: PersonSource | null; programme: string | null; dateDebut: string; dateFin: string | null }): Cells {
  return { intitule: text(p.titre), acronyme: text(p.acronyme), coordinateur: name(p.coordinateur), financement: text(p.programme), debut: p.dateDebut, fin: p.dateFin };
}

/** Rubriques propres au rapport : les cellules sont les valeurs saisies (clés identiques aux colonnes). */
export function cellsSaisie(code: SectionCode, valeurs: Record<string, string | null>): Cells {
  const cols = SECTION_CONFIG.get(code)?.colonnes.liste ?? [];
  return Object.fromEntries(cols.map(c => [c.key, text(valeurs[c.key] ?? null)]));
}

/** Informations manquantes d'une ligne pour le rapport (règles `completude` ; CIN : 8 chiffres). */
export function missingOf(code: SectionCode, cells: Cells): string[] {
  const rules = SECTION_CONFIG.get(code)?.completude ?? [];
  return rules.filter(r => {
    const v = cells[r.cle];
    if (r.cle === 'cin') return !validCin(v ?? null);
    return v === null || v === undefined || v === '';
  }).map(r => r.message);
}

/** Intitulé d'une ligne (« Doctorant : M. Toumi », « Ouvrage : … »). */
export function rowTitle(code: SectionCode, cells: Cells): string {
  const prefix: Partial<Record<SectionCode, string>> = {
    F3: 'Enseignant-chercheur', F4: 'Doctorant', F5: 'Cadre', F6: 'Mastérien', F7: 'Publication', F8: 'Ouvrage', F9: 'Chapitre',
    F10: 'Brevet', F11: 'Obtention végétale', F12: 'Habilitation', F13: 'Thèse', F14: 'Mastère', F15: 'Événement', F16: 'Convention', F17: 'Projet',
  };
  const main = cells['nom'] ?? cells['chercheur'] ?? cells['titre'] ?? cells['denomination'] ?? cells['intitule'] ?? cells['objet'] ?? cells['reference'] ?? '';
  const short = main.replace(/^(\S)\S*\s+(?=\S)/, (_m, c: string) => (cells['nom'] || cells['chercheur'] ? `${c}. ` : _m));
  return prefix[code] ? `${prefix[code]} : ${short || 'sans intitulé'}` : short;
}
