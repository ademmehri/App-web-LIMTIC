import {
  AttentionPoint, CampaignStatus, CampaignTask, RecordState, ReportCampaignDetail, ReportChecks, ReportRecord, SectionCode,
  SectionProgress, TransitionCheck, TransitionCondition,
} from '../models/report.model';
import { SECTIONS, SECTION_BY_CODE, isDone } from './report-sections';

/**
 * Règles de l'écran « Campagne » : droits, conditions de passage entre étapes, points d'attention et
 * tâches. Fonctions pures, utilisées par l'écran et par les données de développement ; le serveur
 * applique les mêmes règles (docs/backend-todo.md, Y-18).
 */

const DAY = 86_400_000;

// ── Droits ───────────────────────────────────────────────────────────
export type CampaignRole = 'super-admin' | 'directeur' | 'administrateur' | 'chercheur';

export interface CampaignRights {
  /** Passer d'une étape à la suivante. */
  steps: boolean;
  /** Forcer un passage dont les conditions ne sont pas remplies (motif obligatoire). */
  force: boolean;
  /** Rouvrir une campagne clôturée (motif obligatoire). */
  reopen: boolean;
  settings: boolean;
  /** Valider, rejeter, valider en lot. */
  validate: boolean;
  /** Voir toutes les lignes (sinon : seulement les siennes). */
  seeAll: boolean;
}

export function rightsFor(role: CampaignRole): CampaignRights {
  const top = role === 'super-admin' || role === 'directeur';
  return {
    steps: top,
    force: role === 'super-admin',
    reopen: role === 'super-admin',
    settings: top,
    validate: top || role === 'administrateur',
    seeAll: role !== 'chercheur',
  };
}

// ── Libellés ─────────────────────────────────────────────────────────
export const RECORD_STATE_LABEL: Record<RecordState, string> = {
  BROUILLON: 'Brouillon', SOUMIS: 'Soumis', VALIDE: 'Validé', VERROUILLE: 'Verrouillé', REJETE: 'Rejeté',
};

/** Colonnes du suivi : les lignes rejetées sont dans « Brouillon », marquées en rouge. */
export const BOARD_COLUMNS: { key: Exclude<RecordState, 'REJETE'>; label: string }[] = [
  { key: 'BROUILLON', label: 'Brouillon' },
  { key: 'SOUMIS', label: 'Soumis' },
  { key: 'VALIDE', label: 'Validé' },
  { key: 'VERROUILLE', label: 'Verrouillé' },
];

export const columnOf = (s: RecordState): Exclude<RecordState, 'REJETE'> => (s === 'REJETE' ? 'BROUILLON' : s);

/** Unité de chaque rubrique, pour les tâches (« Valider 5 thèses (F13) »). */
const UNITS: Record<SectionCode, [string, string]> = {
  F1: ['fiche d’identité', 'fiches d’identité'], F2: ['partie du résumé', 'parties du résumé'],
  F3: ['enseignant-chercheur', 'enseignants-chercheurs'], F4: ['doctorant', 'doctorants'], F5: ['cadre', 'cadres'],
  F6: ['mastérien', 'mastériens'], F7: ['publication', 'publications'], F8: ['ouvrage', 'ouvrages'], F9: ['chapitre', 'chapitres'],
  F10: ['brevet', 'brevets'], F11: ['obtention végétale', 'obtentions végétales'], F12: ['habilitation', 'habilitations'],
  F13: ['thèse', 'thèses'], F14: ['mastère', 'mastères'], F15: ['événement', 'événements'], F16: ['convention', 'conventions'],
  F17: ['projet', 'projets'], F18: ['ligne de budget', 'lignes de budget'],
};
export const unitOf = (code: SectionCode, n: number) => `${n} ${UNITS[code][n > 1 ? 1 : 0]}`;

const count = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const frDay = (iso: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00:00`));
const codes = (list: SectionCode[]) => (list.length > 4 ? `${list.slice(0, 4).join(', ')}…` : list.join(', '));

/** Jours écoulés depuis une date ISO (0 le jour même). */
export function daysSince(iso: string, now = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / DAY));
}

/** Seuil au-delà duquel une ligne soumise est signalée « en attente ». */
export const STALE_DAYS = 7;
export const isStale = (r: ReportRecord, now = new Date()) => r.etat === 'SOUMIS' && !!r.soumisLe && daysSince(r.soumisLe, now) > STALE_DAYS;

/** Une ligne est « mienne » pour un chercheur ; un rôle « voir tout » voit tout. */
export const visibleTo = (r: ReportRecord, rights: CampaignRights) => rights.seeAll || r.mienne;

// ── Mouvements d'un enregistrement ───────────────────────────────────
export type RecordMove = 'submit' | 'validate' | 'reject';

/**
 * Mouvement autorisé d'une ligne vers une colonne, `null` sinon :
 * - Brouillon (ou rejeté) → Soumis : ses propres lignes, pendant la saisie (pendant la revue : lignes rejetées seulement) ;
 * - Soumis → Validé ou → Brouillon (rejet motivé) : droit de validation, pendant la saisie ou la revue ;
 * - aucune ligne n'est déposée dans « Verrouillé » (verrouillage à la clôture) ; une campagne clôturée est en lecture seule.
 */
export function moveTo(r: ReportRecord, target: RecordState, rights: CampaignRights, status: CampaignStatus, readOnly: boolean): RecordMove | null {
  if (readOnly || status === 'CLOTUREE' || status === 'PREPARATION' || target === 'VERROUILLE') return null;
  const from = r.etat;
  if (target === 'SOUMIS' && (from === 'BROUILLON' || from === 'REJETE') && r.mienne) {
    return status === 'SAISIE' || from === 'REJETE' ? 'submit' : null;
  }
  if (from === 'SOUMIS' && rights.validate) {
    if (target === 'VALIDE') return 'validate';
    if (target === 'BROUILLON' || target === 'REJETE') return 'reject';
  }
  return null;
}

// ── Conditions de passage ────────────────────────────────────────────
export interface TransitionInput {
  campaign: ReportCampaignDetail;
  sections: SectionProgress[];
  checks: ReportChecks | null;
  now?: Date;
}

const todayIso = (now: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
};

/**
 * Conditions des trois passages :
 * - Préparation → Saisie (toutes) : dates fixées ; un responsable ou « Néant » pour chaque rubrique ; F1 saisie
 *   et sans brouillon ;
 * - Saisie → Revue (au moins une) : échéance de saisie atteinte ; ou toutes les rubriques soumises (aucun
 *   brouillon ni rejet) ou marquées « Néant » ;
 * - Revue → Clôturée (toutes) : aucun contrôle bloquant (impératif, jamais forcé) ; aucune ligne soumise en
 *   attente ; résumé F2 et budget F18 entièrement validés.
 */
export function transitionChecks({ campaign: c, sections, checks, now = new Date() }: TransitionInput): TransitionCheck[] {
  const p = c.parametres;
  const byCode = new Map(sections.map(s => [s.code, s]));
  const get = (code: SectionCode) => byCode.get(code);
  const cond = (key: string, label: string, ok: boolean, detail: string | null = null, imperative = false): TransitionCondition =>
    ({ key, label, ok, detail, imperative });

  const missingDates = [
    ['ouverture', p.ouverture], ['fin de la saisie', p.finSaisie], ['fin de la revue', p.finRevue], ['clôture prévue', p.cloturePrevue],
  ].filter(([, v]) => !v).map(([k]) => k as string);
  const assigned = new Map(p.rubriques.map(r => [r.code, r]));
  const unassigned = SECTIONS.map(s => s.code).filter(code => {
    const a = assigned.get(code);
    return !a || (!a.responsable && !a.neant);
  });
  const f1 = get('F1');
  const f1Ok = !!f1 && f1.total > 0 && f1.brouillons + f1.rejetees === 0;

  const deadlineOk = !!c.finSaisie && todayIso(now) >= c.finSaisie;
  const notSubmitted = sections.filter(s => !s.neant && (s.total === 0 || s.brouillons + s.rejetees > 0)).map(s => s.code);

  const pending = sections.reduce((n, s) => n + s.soumises, 0);
  const blocking = checks?.bloquants ?? null;
  const f2 = get('F2');
  const f18 = get('F18');
  const validated = (s: SectionProgress | undefined) => !!s && s.total > 0 && isDone(s);

  const prep: TransitionCondition[] = [
    cond('dates', 'Dates de la campagne fixées', !missingDates.length, missingDates.length ? `À renseigner : ${missingDates.join(', ')}` : null),
    cond('responsables', 'Un responsable (ou « Néant ») pour chaque rubrique', !unassigned.length,
      unassigned.length ? `${count(unassigned.length, 'rubrique sans responsable', 'rubriques sans responsable')} : ${codes(unassigned)}` : null),
    cond('f1', 'Identité de la structure (F1) complétée', f1Ok, f1Ok ? null : !f1 || f1.total === 0 ? 'Fiche d’identité non saisie' : 'Fiche d’identité encore en brouillon'),
  ];
  const entry: TransitionCondition[] = [
    cond('echeance', 'Échéance de saisie atteinte', deadlineOk, c.finSaisie ? `Fin de la saisie : ${frDay(c.finSaisie)}` : 'Échéance non fixée'),
    cond('rubriques', 'Toutes les rubriques soumises ou marquées « Néant »', !notSubmitted.length,
      notSubmitted.length ? `${count(notSubmitted.length, 'rubrique incomplète', 'rubriques incomplètes')} : ${codes(notSubmitted)}` : null),
  ];
  const review: TransitionCondition[] = [
    cond('controles', 'Aucun contrôle bloquant', blocking === 0,
      blocking === null ? 'Contrôles non vérifiés' : blocking ? count(blocking, 'contrôle bloquant à corriger', 'contrôles bloquants à corriger') : null, true),
    cond('soumis', 'Aucune ligne « Soumis » en attente', pending === 0, pending ? count(pending, 'ligne à valider ou rejeter', 'lignes à valider ou rejeter') : null),
    cond('f2', 'Résumé (F2) validé par le directeur', validated(f2), validated(f2) ? null : 'Toutes les parties du résumé doivent être validées'),
    cond('f18', 'Budget (F18) validé par le directeur', validated(f18), validated(f18) ? null : c.arreteBudget ? `Budget arrêté au ${frDay(c.arreteBudget)}` : 'Budget non validé'),
  ];

  const all = (l: TransitionCondition[]) => l.every(x => x.ok);
  return [
    { from: 'PREPARATION', to: 'SAISIE', mode: 'toutes', conditions: prep, pret: all(prep), forcable: true },
    { from: 'SAISIE', to: 'REVUE', mode: 'une', conditions: entry, pret: entry.some(x => x.ok), forcable: true },
    { from: 'REVUE', to: 'CLOTUREE', mode: 'toutes', conditions: review, pret: all(review), forcable: review.every(x => x.ok || !x.imperative) },
  ];
}

// ── Points d'attention ───────────────────────────────────────────────
export interface AttentionSources {
  year: number;
  /** Doctorants inscrits pendant l'année ; `null` : source indisponible. */
  doctorants: { etablissement: string | null; cin: string | null }[] | null;
  masteriens: { cin: string | null }[] | null;
  cadres: { cin: string | null }[] | null;
  /** Publications de l'année : `interne` vrai si au moins un auteur est membre du laboratoire. */
  publications: { interne: boolean }[] | null;
  rubriques: { code: SectionCode; responsable: unknown | null; neant: boolean }[];
  records: ReportRecord[];
  now?: Date;
}

/** CIN tunisien : 8 chiffres. */
export const validCin = (cin: string | null) => !!cin && /^\d{8}$/.test(cin.trim());

/**
 * Points d'attention, chacun calculé à partir des données (seuls les points non nuls sont renvoyés) :
 * - doctorants inscrits sans établissement d'inscription ;
 * - publications de l'année sans aucun auteur membre du laboratoire ;
 * - CIN manquants ou invalides (8 chiffres) : doctorants, mastériens, cadres ;
 * - rubriques sans responsable et non marquées « Néant » ;
 * - lignes soumises depuis plus de 7 jours.
 */
export function attentionPoints(s: AttentionSources): AttentionPoint[] {
  const now = s.now ?? new Date();
  const out: AttentionPoint[] = [];
  const push = (p: AttentionPoint) => { if (p.nombre > 0) out.push(p); };

  if (s.doctorants) {
    const n = s.doctorants.filter(d => !d.etablissement?.trim()).length;
    push({ key: 'doctorants-etablissement', label: 'Doctorants sans établissement', detail: 'Établissement d’inscription manquant (F4)', nombre: n });
  }
  if (s.publications) {
    const n = s.publications.filter(p => !p.interne).length;
    push({ key: 'publications-auteur', label: 'Publications sans auteur du laboratoire', detail: `Publications ${s.year} sans membre du LIMTIC parmi les auteurs`, nombre: n });
  }
  const parts: [string, string, number][] = [];
  if (s.doctorants) parts.push(['doctorant', 'doctorants', s.doctorants.filter(d => !validCin(d.cin)).length]);
  if (s.masteriens) parts.push(['mastérien', 'mastériens', s.masteriens.filter(d => !validCin(d.cin)).length]);
  if (s.cadres) parts.push(['cadre', 'cadres', s.cadres.filter(d => !validCin(d.cin)).length]);
  const cin = parts.filter(([, , n]) => n > 0);
  push({ key: 'cin', label: 'CIN manquants ou invalides', detail: cin.map(([one, many, n]) => count(n, one, many)).join(', '), nombre: cin.reduce((n, [, , k]) => n + k, 0) });

  const orphans = s.rubriques.filter(r => !r.responsable && !r.neant).map(r => r.code);
  push({ key: 'rubriques-responsable', label: 'Rubriques sans responsable', detail: orphans.length ? codes(orphans) : '', nombre: orphans.length });

  const stale = s.records.filter(r => isStale(r, now)).length;
  push({ key: 'soumis-7j', label: `Lignes soumises depuis plus de ${STALE_DAYS} jours`, detail: 'En attente de validation ou de rejet', nombre: stale });
  return out;
}

// ── Tâches ───────────────────────────────────────────────────────────
export interface TaskInput {
  campaign: ReportCampaignDetail;
  sections: SectionProgress[];
  records: ReportRecord[];
  rights: CampaignRights;
  /** Nom du compte connecté. */
  me: string;
  now?: Date;
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/**
 * Tâches du compte connecté :
 * - droit de validation : « Valider N … (Fx) » par rubrique ayant des lignes soumises ;
 * - lignes à soi : « Soumettre N brouillons », « Corriger N lignes rejetées » (motif du dernier rejet) ;
 * - rubriques dont on est responsable : à compléter (F2 : résumé, F18 : budget avant l'arrêté), ou faites ;
 * échéance : arrêté du budget pour F18, fin de la revue pendant la revue, sinon fin de la saisie.
 */
export function campaignTasks({ campaign: c, sections, records, rights, me, now = new Date() }: TaskInput): CampaignTask[] {
  if (c.statut === 'CLOTUREE' || c.statut === 'PREPARATION') return [];
  const due = c.statut === 'REVUE' ? c.finRevue : c.finSaisie;
  const tasks: CampaignTask[] = [];

  if (rights.validate) {
    const bySection = new Map<SectionCode, ReportRecord[]>();
    records.filter(r => r.etat === 'SOUMIS').forEach(r => bySection.set(r.section, [...(bySection.get(r.section) ?? []), r]));
    for (const s of SECTIONS) {
      const list = bySection.get(s.code);
      if (!list) continue;
      const oldest = Math.max(...list.map(r => (r.soumisLe ? daysSince(r.soumisLe, now) : 0)));
      tasks.push({
        id: `valider-${s.code}`, titre: `Valider ${unitOf(s.code, list.length)} (${s.code})`,
        detail: oldest > 0 ? `La plus ancienne attend depuis ${count(oldest, 'jour', 'jours')}` : 'Soumises aujourd’hui',
        etat: 'A_FAIRE', echeance: due, section: s.code,
      });
    }
  }

  const mine = records.filter(r => r.mienne);
  const drafts = mine.filter(r => r.etat === 'BROUILLON');
  const rejected = mine.filter(r => r.etat === 'REJETE');
  if (drafts.length && c.statut === 'SAISIE') {
    tasks.push({ id: 'soumettre', titre: `Soumettre ${count(drafts.length, 'brouillon', 'brouillons')}`, detail: 'Vos lignes ne sont pas encore transmises pour validation', etat: 'EN_COURS', echeance: c.finSaisie, section: null });
  }
  if (rejected.length) {
    tasks.push({ id: 'corriger', titre: `Corriger ${count(rejected.length, 'ligne rejetée', 'lignes rejetées')}`, detail: rejected[0].motif ?? 'Motif indiqué sur chaque ligne', etat: 'A_FAIRE', echeance: due, section: rejected[0].section });
  }

  const owned = sections.filter(s => !!me && s.responsable && norm(s.responsable.nom) === norm(me));
  for (const s of owned) {
    const def = SECTION_BY_CODE.get(s.code)!;
    const done = isDone(s);
    const titre = s.code === 'F2' ? 'Compléter le résumé F2'
      : s.code === 'F18' ? `Saisir le budget F18${c.arreteBudget ? ` avant l’arrêté du ${frDay(c.arreteBudget).replace(/ \d{4}$/, '')}` : ''}`
      : `Compléter la rubrique ${s.code}`;
    tasks.push({
      id: `rubrique-${s.code}`, titre: done ? `${def.nom} (${s.code}) complète` : titre,
      detail: done ? (s.neant ? 'Marquée « Néant » cette année' : 'Toutes les lignes sont validées') : `${s.validees} sur ${s.total} lignes validées · ${def.nom}`,
      etat: done ? 'FAIT' : s.total > 0 ? 'EN_COURS' : 'A_FAIRE',
      echeance: done ? null : s.code === 'F18' ? c.arreteBudget : due, section: s.code,
    });
  }

  const rank = { A_FAIRE: 0, EN_COURS: 0, FAIT: 1 };
  return tasks.sort((a, b) => rank[a.etat] - rank[b.etat] || (a.echeance ?? '9').localeCompare(b.echeance ?? '9'));
}
