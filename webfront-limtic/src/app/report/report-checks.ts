import {
  BudgetLine, CheckElement, CheckResult, ReportSummary, SectionCode, SectionProgress, SectionRow, SummaryKey,
} from '../models/report.model';
import { validCin } from './campaign-rules';
import { CHECK_LIMITS, CHECK_RULES, CheckCode, CheckRule } from './report-checks.config';
import { SECTION_CONFIG, SUMMARY_LINES } from './report-sections.config';

/** Données lues par les contrôles (le serveur lit les mêmes, voir docs/backend-todo.md, Y-20). */
export interface CheckDataset {
  annee: number;
  progress: SectionProgress[];
  rows: Partial<Record<SectionCode, SectionRow[]>>;
  /** Cellules de la page de garde (F1). */
  identite: Record<string, string | null>;
  resume: { historique: string; thematiques: string; bilan: string } | null;
  budget: BudgetLine[] | null;
  summary: ReportSummary | null;
  /** Dates d'inscription et de soutenance des doctorants (F4, F13), par ligne. */
  parcours: Record<string, { inscription: string | null; soutenance: string | null }>;
  ignores: Record<string, CheckResult['ignore']>;
}

export const checkId = (code: CheckCode, section: SectionCode) => `${code}:${section}`;

const norm = (v: string) => v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const day = (iso: string) => DATE.format(new Date(`${iso.slice(0, 10)}T12:00:00`));
const line = (r: SectionRow, detail: string | null): CheckElement => ({ libelle: r.intitule, detail, ligne: r.id });

/** Lignes qui comptent pour le rapport : tout sauf les rejets (renvoyés en brouillon à leur auteur). */
const live = (rows: SectionRow[] | undefined) => (rows ?? []).filter(r => r.etat !== 'REJETE');

/** Noms des membres de l'année (F3 à F6), pour reconnaître les auteurs du laboratoire. */
function members(d: CheckDataset): Set<string> {
  const out = new Set<string>();
  for (const code of ['F3', 'F4', 'F5', 'F6'] as SectionCode[]) {
    for (const r of d.rows[code] ?? []) if (r.cellules['nom']) out.add(norm(r.cellules['nom']));
  }
  return out;
}

/** Mots du bilan rapprochés d'un indicateur du récapitulatif. */
const BILAN_WORDS: [RegExp, SummaryKey][] = [
  [/^(publications?|articles?)( impact[ée]e?s?| index[ée]e?s?)?$/, 'publications'],
  [/^ouvrages?$/, 'ouvrages'],
  [/^chapitres?$/, 'chapitres'],
  [/^brevets?$/, 'brevets'],
  [/^habilitations?$/, 'habilitations'],
  [/^th[eè]ses?( soutenues?)?$/, 'theses'],
  [/^(mast[eè]res?|m[ée]moires?)( soutenus?)?$/, 'masteres'],
  [/^doctorants?$/, 'doctorants'],
  [/^(s[ée]minaires?|journ[ée]es?)$/, 'seminaires'],
  [/^conventions?$/, 'conventions'],
  [/^projets?$/, 'projets'],
];

function bilanFigures(text: string): { cite: number; mot: string; key: SummaryKey }[] {
  const out: { cite: number; mot: string; key: SummaryKey }[] = [];
  for (const m of text.matchAll(/(\d+)\s+([A-Za-zÀ-ÿ’']+(?:\s+(?:impact[ée]e?s|index[ée]e?s|soutenues?|soutenus))?)/g)) {
    const mot = m[2].toLowerCase();
    const hit = BILAN_WORDS.find(([re]) => re.test(mot));
    if (hit) out.push({ cite: Number(m[1]), mot: `${m[1]} ${m[2]}`, key: hit[1] });
  }
  return out;
}

/** Éléments signalés par une règle dans une rubrique ; `null` : contrôle sans objet (données absentes). */
function evaluate(rule: CheckRule, code: SectionCode, d: CheckDataset): CheckElement[] | null {
  const rows = live(d.rows[code]);
  const progress = d.progress.find(p => p.code === code);
  switch (rule.code) {
    case 'PAGE_DE_GARDE':
      return SECTION_CONFIG.get('F1')!.completude.filter(c => !d.identite[c.cle]).map(c => ({
        libelle: c.message, detail: c.cle === 'code' ? 'Champ pas encore disponible dans les paramètres du site' : null, ligne: null,
      }));

    case 'CHAMP_OBLIGATOIRE': {
      if (progress?.neant) return [];
      if (code === 'F2') {
        if (!d.resume) return null;
        return SECTION_CONFIG.get('F2')!.completude.filter(c => !d.resume![c.cle as 'bilan'].trim()).map(c => ({ libelle: c.message, detail: null, ligne: null }));
      }
      if (code === 'F18') {
        if (!d.budget) return null;
        const incomplete = d.budget.filter(b => !b.rubrique.trim() || b.alloue === null);
        if (!d.budget.length) return [{ libelle: 'Aucune rubrique budgétaire saisie', detail: null, ligne: null }];
        return incomplete.map(b => ({ libelle: b.rubrique || 'Rubrique sans intitulé', detail: 'Crédits alloués manquants', ligne: null }));
      }
      const skip = new Set(['cin', ...(code === 'F13' ? ['directeurs'] : [])]);
      const rules = SECTION_CONFIG.get(code)!.completude.filter(c => !skip.has(c.cle));
      return rows.flatMap(r => {
        const missing = rules.filter(c => (c.cle === 'fichier' ? !r.pieceJointe && !r.cellules[c.cle] : !r.cellules[c.cle])).map(c => c.message);
        return missing.length ? [line(r, missing.join(' · '))] : [];
      });
    }

    case 'CIN': {
      const seen = new Map<string, number>();
      rows.forEach(r => { const c = r.cellules['cin']?.trim(); if (validCin(c ?? null)) seen.set(c!, (seen.get(c!) ?? 0) + 1); });
      return rows.flatMap(r => {
        const c = r.cellules['cin']?.trim() ?? null;
        if (!c) return [line(r, 'CIN manquant')];
        if (!validCin(c)) return [line(r, 'CIN invalide : 8 chiffres attendus')];
        return (seen.get(c) ?? 0) > 1 ? [line(r, `CIN en double (se termine par ${c.slice(-4)})`)] : [];
      });
    }

    case 'PUBLICATION_AUTEUR': {
      const team = members(d);
      if (!team.size) return null;
      return rows.filter(r => {
        const names = (r.cellules['auteurs'] ?? '').split(/,|;| et /).map(norm).filter(Boolean);
        return !names.some(n => team.has(n));
      }).map(r => line(r, r.cellules['auteurs'] ? `Auteurs : ${r.cellules['auteurs']}` : 'Aucun auteur renseigné'));
    }

    case 'THESE_ENCADRANT':
      return rows.filter(r => !r.cellules['directeurs']).map(r => line(r, 'Directeur de thèse manquant'));

    case 'RESUME_LONGUEUR': {
      if (!d.resume) return null;
      const parts: [string, string][] = [['Historique', d.resume.historique], ['Thématiques de recherche', d.resume.thematiques], ['Bilan de l’année', d.resume.bilan]];
      return parts.filter(([, t]) => t.length > CHECK_LIMITS.resume).map(([l, t]) => ({ libelle: l, detail: `${t.length} caractères sur ${CHECK_LIMITS.resume}`, ligne: null }));
    }

    case 'RUBRIQUE_VIDE':
      if (!progress) return null;
      return progress.total === 0 && !progress.neant ? [{ libelle: `${code} ${SECTION_CONFIG.get(code)!.titre}`, detail: 'Aucune ligne', ligne: null }] : [];

    case 'LIGNES_SOUMISES':
      return (d.rows[code] ?? []).filter(r => r.etat === 'SOUMIS').map(r => line(r, r.soumisLe ? `Soumis le ${day(r.soumisLe)} par ${r.auteur}` : `Saisi par ${r.auteur}`));

    case 'DOUBLON': {
      const keyOf = (r: SectionRow) => {
        const doi = r.cellules['doi']?.toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '').trim();
        return [doi ? `doi:${doi}` : null, r.cellules['titre'] ? `t:${norm(r.cellules['titre'])}` : null].filter((k): k is string => !!k);
      };
      const groups = new Map<string, SectionRow[]>();
      rows.forEach(r => keyOf(r).forEach(k => groups.set(k, [...(groups.get(k) ?? []), r])));
      const flagged = new Map<string, string>();
      for (const [k, list] of groups) {
        if (list.length < 2) continue;
        list.forEach(r => flagged.has(r.id) || flagged.set(r.id, k.startsWith('doi:') ? 'Même DOI qu’une autre ligne' : 'Même titre qu’une autre ligne'));
      }
      return rows.filter(r => flagged.has(r.id)).map(r => line(r, flagged.get(r.id)!));
    }

    case 'BUDGET_DEPASSE':
      if (!d.budget) return null;
      return d.budget.filter(b => b.alloue !== null && b.engage !== null && b.engage > b.alloue)
        .map(b => ({ libelle: b.rubrique, detail: `Engagés ${money(b.engage!)} pour ${money(b.alloue!)} alloués`, ligne: null }));

    case 'BILAN_CHIFFRES': {
      const values = d.summary?.valeurs;
      if (!d.resume?.bilan.trim() || !values) return null;
      return bilanFigures(d.resume.bilan).filter(f => values[f.key] !== null && values[f.key] !== f.cite).map(f => {
        const l = SUMMARY_LINES.find(x => x.key === f.key)!;
        return { libelle: `« ${f.mot} » dans le bilan`, detail: `Récapitulatif ${l.code} ${l.intitule} : ${values[f.key]}`, ligne: null };
      });
    }

    case 'DOCTORAT_DUREE': {
      const end = Date.UTC(d.annee, 11, 31);
      return rows.flatMap(r => {
        const p = d.parcours[r.id];
        if (!p?.inscription) return [];
        const years = Math.floor((end - Date.parse(`${p.inscription.slice(0, 10)}T00:00:00Z`)) / (365.25 * 86_400_000));
        return years > CHECK_LIMITS.doctoratAnnees ? [line(r, `Inscrit le ${day(p.inscription)} : ${years} ans au 31/12/${d.annee}`)] : [];
      });
    }

    case 'DATES_THESE':
      return rows.flatMap(r => {
        const p = d.parcours[r.id];
        return p?.inscription && p.soutenance && p.soutenance < p.inscription
          ? [line(r, `Soutenance le ${day(p.soutenance)}, inscription le ${day(p.inscription)}`)] : [];
      });

    case 'VARIATION': {
      const s = d.summary;
      if (!s?.precedent) return null;
      return SUMMARY_LINES.filter(l => l.section === code).flatMap(l => {
        const cur = s.valeurs[l.key];
        const prev = s.precedent![l.key];
        if (cur === null || prev === null) return [];
        const delta = cur - prev;
        const pctDelta = prev === 0 ? Infinity : Math.abs(delta) / prev * 100;
        if (Math.abs(delta) < CHECK_LIMITS.variationMin || pctDelta < CHECK_LIMITS.variationPct) return [];
        const rel = prev === 0 ? '' : ` (${delta > 0 ? '+' : '−'}${Math.round(pctDelta)} %)`;
        return [{ libelle: `${l.code} ${l.intitule}`, detail: `${cur} en ${d.annee}, ${prev} en ${d.annee - 1}${rel}`, ligne: null }];
      });
    }
  }
}

const MONEY = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const money = (v: number) => `${MONEY.format(v)} TND`;

/** Évalue toutes les règles de `report-checks.config.ts` ; les contrôles sans objet sont omis. */
export function runChecks(d: CheckDataset): CheckResult[] {
  const out: CheckResult[] = [];
  for (const rule of CHECK_RULES) {
    for (const section of rule.sections) {
      const elements = evaluate(rule, section, d);
      if (elements === null) continue;
      const id = checkId(rule.code, section);
      const ignore = rule.niveau === 'AVERTISSEMENT' ? d.ignores[id] ?? null : null;
      out.push({
        id, code: rule.code, niveau: rule.niveau, section, elements,
        etat: !elements.length ? 'REUSSI' : ignore ? 'IGNORE' : 'ECHEC',
        message: elements.length ? rule.message(elements.length, section) : '',
        ignore: elements.length ? ignore : null,
      });
    }
  }
  return out;
}

/** Compteurs : contrôles en échec par niveau (un contrôle = une règle dans une rubrique). */
export function checkCounts(results: CheckResult[]): { bloquants: number; avertissements: number; reussis: number; ignores: number; total: number } {
  const failed = (lvl: CheckResult['niveau']) => results.filter(r => r.niveau === lvl && r.etat === 'ECHEC').length;
  return {
    bloquants: failed('BLOQUANT'), avertissements: failed('AVERTISSEMENT'),
    reussis: results.filter(r => r.etat === 'REUSSI').length, ignores: results.filter(r => r.etat === 'IGNORE').length, total: results.length,
  };
}
