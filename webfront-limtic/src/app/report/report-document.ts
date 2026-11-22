import { BudgetLine, ReportPreviewData, SectionCode, SectionRow, SummaryLineDetail } from '../models/report.model';
import { ColumnDef, SECTION_CONFIG, SECTION_ORDER, SUMMARY_LINE, SUMMARY_PARTS } from './report-sections.config';

/**
 * Gabarit du rapport d'activité : ordre des parties, numérotation des rubriques, intitulés et découpage en
 * pages A4. L'aperçu le rend en HTML ; le serveur suit la même structure pour le Word et le PDF
 * (docs/backend-todo.md, Y-20), pour que l'aperçu et le fichier généré soient identiques.
 */
export type DocBlock =
  | { kind: 'cover' }
  | { kind: 'heading'; numero: string; titre: string; code: SectionCode | null; suite: boolean }
  | { kind: 'resume'; parts: { titre: string; texte: string }[] }
  | { kind: 'table'; code: SectionCode; columns: ColumnDef[]; rows: SectionRow[]; first: number }
  | { kind: 'nil'; code: SectionCode }
  | { kind: 'budget'; lines: BudgetLine[] }
  | { kind: 'summary'; part: string; lines: SummaryLineDetail[] };

export interface DocPage {
  numero: number;
  blocks: DocBlock[];
  /** Rubriques présentes sur la page (contrôles de la page affichée). */
  sections: SectionCode[];
  /** Libellé court de la miniature. */
  label: string;
  /** Lignes de tableau sur la page. */
  rows: number;
}

/** Capacité d'une page A4 portrait, en lignes de tableau d'une hauteur standard. */
const CAPACITY = 30;
const COST = { heading: 2.5, tableHead: 1.6, nil: 1.6, resumePart: 6, summaryHead: 2 };

const rowCost = (r: SectionRow, cols: ColumnDef[]) => {
  const longest = Math.max(0, ...cols.map(c => (r.cellules[c.key] ?? '').length / (c.width === 'lg' ? 2 : 1)));
  return longest > 70 ? 2 : 1;
};

export function sectionNumber(code: SectionCode): string {
  return String(SECTION_ORDER.indexOf(code) + 1);
}

/** Colonnes du document : le CIN n'apparaît masqué ou en clair que selon l'option choisie, jamais retiré. */
export function documentColumns(code: SectionCode): ColumnDef[] {
  return SECTION_CONFIG.get(code)!.colonnes.liste;
}

export function buildDocument(data: ReportPreviewData): DocPage[] {
  const pages: DocPage[] = [{ numero: 1, blocks: [{ kind: 'cover' }], sections: ['F1'], label: 'Page de garde', rows: 0 }];
  let page = null as DocPage | null;
  let used = 0;
  const open = (label: string) => {
    page = { numero: pages.length + 1, blocks: [], sections: [], label, rows: 0 };
    pages.push(page);
    used = 0;
  };
  const room = (cost: number, label: string) => {
    if (!page || used + cost > CAPACITY) open(label);
  };
  const push = (b: DocBlock, cost: number, code: SectionCode | null) => {
    page!.blocks.push(b);
    used += cost;
    if (code && !page!.sections.includes(code)) page!.sections.push(code);
  };

  for (const code of SECTION_ORDER.filter(c => c !== 'F1')) {
    const cfg = SECTION_CONFIG.get(code)!;
    const sec = data.sections.find(s => s.code === code);
    const heading = (suite: boolean): DocBlock => ({ kind: 'heading', numero: sectionNumber(code), titre: cfg.titre, code, suite });

    if (code === 'F2') {
      open('Résumé');
      push(heading(false), COST.heading, code);
      const r = data.resume;
      push({ kind: 'resume', parts: [
        { titre: 'Historique', texte: r?.historique ?? '' }, { titre: 'Thématiques de recherche', texte: r?.thematiques ?? '' }, { titre: 'Bilan de l’année', texte: r?.bilan ?? '' },
      ] }, COST.resumePart * 3, code);
      used = CAPACITY;
      continue;
    }
    if (code === 'F18') {
      room(COST.heading + COST.tableHead + Math.max(1, data.budget.length) + 1, cfg.titreCourt);
      push(heading(false), COST.heading, code);
      push({ kind: 'budget', lines: data.budget }, COST.tableHead + Math.max(1, data.budget.length) + 1, code);
      continue;
    }

    const cols = documentColumns(code);
    const rows = sec?.lignes ?? [];
    if (sec?.neant || !rows.length) {
      room(COST.heading + COST.nil, cfg.titreCourt);
      push(heading(false), COST.heading, code);
      push({ kind: 'nil', code }, COST.nil, code);
      continue;
    }
    room(COST.heading + COST.tableHead + Math.min(3, rows.length), cfg.titreCourt);
    push(heading(false), COST.heading, code);
    let i = 0;
    while (i < rows.length) {
      if (i > 0) {
        open(`${cfg.titreCourt} (suite)`);
        push(heading(true), COST.heading, code);
      }
      const chunk: SectionRow[] = [];
      let cost = COST.tableHead;
      while (i < rows.length && used + cost + rowCost(rows[i], cols) <= CAPACITY) {
        cost += rowCost(rows[i], cols);
        chunk.push(rows[i++]);
      }
      if (!chunk.length) chunk.push(rows[i++]);
      push({ kind: 'table', code, columns: cols, rows: chunk, first: i - chunk.length }, cost, code);
      page!.rows += chunk.length;
    }
  }

  open('Récapitulatif');
  push({ kind: 'heading', numero: String(SECTION_ORDER.length + 1), titre: 'Tableau récapitulatif', code: null, suite: false }, COST.heading, null);
  for (const part of SUMMARY_PARTS) {
    const lines = data.recapitulatif.filter(l => SUMMARY_LINE.get(l.code)?.part === part.key);
    if (!lines.length) continue;
    room(COST.summaryHead + lines.length, 'Récapitulatif');
    push({ kind: 'summary', part: part.label, lines }, COST.summaryHead + lines.length, null);
    lines.forEach(l => { const s = SUMMARY_LINE.get(l.code)!.section; if (!page!.sections.includes(s)) page!.sections.push(s); });
  }
  return pages;
}
