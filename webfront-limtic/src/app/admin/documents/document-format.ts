import { IconName } from '../../shared/icon/icon';
import { PillTone } from '../ui/status-pill/status-pill';
import { DocumentDto, DocumentStatut, DocumentVisibilite } from '../../models/document.model';

export const STATUS_META: Record<DocumentStatut, { label: string; tone: PillTone }> = {
  TELEVERSE: { label: 'En file d’attente', tone: 'teal' },
  EN_TRAITEMENT: { label: 'En traitement', tone: 'teal' },
  A_VERIFIER: { label: 'À vérifier', tone: 'warning' },
  PUBLIE: { label: 'Publié', tone: 'success' },
  ECHEC: { label: 'Échec', tone: 'danger' },
  RETIRE: { label: 'Retiré', tone: 'neutral' },
};

export interface VisibilityMeta {
  label: string;
  icon: IconName;
  hint: string;
}

export const VISIBILITY_META: Record<DocumentVisibilite, VisibilityMeta> = {
  PUBLIC: { label: 'Public', icon: 'globe', hint: 'Tout le monde peut trouver le document et télécharger le PDF.' },
  PUBLIC_RESUME_SEUL: {
    label: 'Public, résumé seul', icon: 'eyeOff',
    hint: 'Le document apparaît dans la recherche avec son résumé, sans le PDF.',
  },
  INTERNE: { label: 'Interne', icon: 'building', hint: 'Seulement les membres connectés du laboratoire.' },
  PRIVE: { label: 'Privé', icon: 'lock', hint: 'Seulement les administrateurs et les auteurs.' },
};

export const VISIBILITY_ORDER: DocumentVisibilite[] = ['PUBLIC', 'PUBLIC_RESUME_SEUL', 'INTERNE', 'PRIVE'];

export const LANGUAGES: { value: string; label: string }[] = [
  { value: 'FR', label: 'Français' },
  { value: 'EN', label: 'Anglais' },
  { value: 'AR', label: 'Arabe' },
  { value: 'INCONNUE', label: 'Non détectée' },
];

export function languageLabel(code: string | null): string {
  return LANGUAGES.find(l => l.value === code)?.label ?? (code || 'Non détectée');
}

export const isProcessing = (d: Pick<DocumentDto, 'statut'>) => d.statut === 'TELEVERSE' || d.statut === 'EN_TRAITEMENT';

export function displayTitle(d: DocumentDto): string {
  return d.titre?.trim() || d.fichiers[0]?.nomOriginal || `Document ${d.id}`;
}

/**
 * Liste d'auteurs extraite ou enregistrée. S'il y a des points-virgules (format d'enregistrement), des barres
 * ou des retours à la ligne, on ne coupe que sur eux : « Nom, Prénom » reste un seul auteur. Sinon on coupe
 * sur les virgules, « et », « and » et « & », jamais à l'intérieur des parenthèses : « Karim Methlouthi
 * (LIMTIC, Tunis) » reste un seul auteur.
 */
export function splitAuthors(raw: string | null): string[] {
  const text = (raw ?? '').trim();
  if (!text) return [];
  const strong = /[;|\n]/.test(text);
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    if (depth === 0) {
      const sep = strong ? c === ';' || c === '|' || c === '\n' : c === ',' || c === '&';
      const word = strong ? null : /^\s+(?:et|and)\s+/i.exec(text.slice(i));
      if (sep || word) {
        out.push(cur);
        cur = '';
        if (word) i += word[0].length - 1;
        continue;
      }
    }
    cur += c;
  }
  out.push(cur);
  return out.map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

export function splitKeywords(raw: string | null): string[] {
  const seen = new Set<string>();
  return (raw ?? '').split(/\s*[,;·•|\n]\s*/).map(s => s.replace(/\.$/, '').trim()).filter(s => {
    const key = s.toLowerCase();
    if (!s || s.length > 60 || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

const DAY = 86_400_000;

/** Embargo encore actif : le document reste caché jusqu'à cette date. */
export function activeEmbargo(d: Pick<DocumentDto, 'dateFinEmbargo'>, now = Date.now()): Date | null {
  const end = parseDate(d.dateFinEmbargo);
  return end && end.getTime() > now ? end : null;
}

const DATE_FMT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const DATE_TIME_FMT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const formatDate = (iso: string | null | undefined) => { const d = parseDate(iso); return d ? DATE_FMT.format(d) : ''; };
export const formatDateTime = (iso: string | null | undefined) => { const d = parseDate(iso); return d ? DATE_TIME_FMT.format(d) : ''; };

/** Libellé court de la visibilité effective (embargo compris). */
export function visibilitySummary(d: DocumentDto): string {
  const meta = VISIBILITY_META[d.visibilite];
  const embargo = activeEmbargo(d);
  return embargo ? `Privé jusqu’au ${DATE_FMT.format(embargo)}, puis ${meta.label.toLowerCase()}` : meta.label;
}

export function visibilityIcon(d: DocumentDto): IconName {
  return activeEmbargo(d) ? 'clock' : VISIBILITY_META[d.visibilite].icon;
}

/** Raison d'un échec, lue dans la dernière étape « ECHEC » de l'historique. */
export function failureReason(d: DocumentDto): string | null {
  const step = [...(d.historique ?? [])].reverse().find(h => h.etape === 'ECHEC');
  return step?.details?.replace(/^Erreur pendant le traitement\s*:\s*/i, '').trim() || null;
}

export type GroupKey = 'date' | 'statut' | 'annee' | 'visibilite';

export interface DocumentGroup {
  key: string;
  label: string;
  items: DocumentDto[];
}

const STATUS_ORDER: DocumentStatut[] = ['A_VERIFIER', 'EN_TRAITEMENT', 'TELEVERSE', 'ECHEC', 'PUBLIE', 'RETIRE'];

export function groupDocuments(list: DocumentDto[], by: GroupKey, now = Date.now()): DocumentGroup[] {
  const groups = new Map<string, DocumentGroup>();
  const add = (key: string, label: string, d: DocumentDto) => {
    const g = groups.get(key) ?? { key, label, items: [] };
    g.items.push(d);
    groups.set(key, g);
  };
  for (const d of list) {
    if (by === 'date') {
      const age = now - (parseDate(d.dateCreation)?.getTime() ?? 0);
      if (age <= 7 * DAY) add('a', '7 derniers jours', d);
      else if (age <= 30 * DAY) add('b', '30 derniers jours', d);
      else add('c', 'Plus ancien', d);
    } else if (by === 'statut') {
      const meta = d.statut === 'TELEVERSE' ? STATUS_META.EN_TRAITEMENT : STATUS_META[d.statut];
      add(String(STATUS_ORDER.indexOf(d.statut === 'TELEVERSE' ? 'EN_TRAITEMENT' : d.statut)), meta.label, d);
    } else if (by === 'annee') {
      add(d.annee ? String(9999 - d.annee) : 'zzzz', d.annee ? String(d.annee) : 'Année inconnue', d);
    } else {
      add(String(VISIBILITY_ORDER.indexOf(d.visibilite)), VISIBILITY_META[d.visibilite].label, d);
    }
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** Champs obligatoires avant publication : titre, au moins un auteur, année. */
export function missingFields(m: { titre: string | null; auteurs: string[] | string | null; annee: number | null }): string[] {
  const authors = Array.isArray(m.auteurs) ? m.auteurs : splitAuthors(m.auteurs);
  const out: string[] = [];
  if (!m.titre?.trim()) out.push('le titre');
  if (!authors.length) out.push('au moins un auteur');
  if (!m.annee) out.push('l’année');
  return out;
}

/** Résultat de `/search/{id}/similar` jugé « doublon probable ». */
export const DUPLICATE_DISTANCE = 0.08;
