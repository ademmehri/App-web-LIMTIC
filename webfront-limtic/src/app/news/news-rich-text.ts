/**
 * Contenu d'une actualité : nettoyage par liste blanche, utilisable côté serveur (sans DOM).
 * Plus large que `sanitizeRichText` (mot du directeur) : intertitres h2 / h3 pour le sommaire,
 * citations et images. Tous les attributs sont retirés, sauf `href` (http, https, mailto, chemin du site) sur
 * les liens et `src` (https ou chemin du site) et `alt` sur les images. Le serveur doit refaire ce
 * nettoyage ; Angular nettoie encore le résultat lors de la liaison [innerHTML].
 */
const ALLOWED = new Set(['p', 'br', 'h2', 'h3', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'blockquote', 'figure', 'figcaption', 'img']);
const RENAME: Record<string, string> = { b: 'strong', i: 'em', h1: 'h2', h4: 'h3', h5: 'h3', h6: 'h3' };

function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs);
  return m ? (m[2] ?? m[3] ?? m[4] ?? '') : null;
}

const escapeAttr = (s: string) => s.replace(/&(?!amp;|lt;|gt;|quot;|#\d+;)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function safeHref(raw: string): string | null {
  const href = raw.trim().replace(/&amp;/g, '&');
  return /^(https?:\/\/|mailto:|\/(?!\/))/i.test(href) ? href.replace(/"/g, '%22') : null;
}

function safeSrc(raw: string): string | null {
  const src = raw.trim().replace(/&amp;/g, '&');
  return /^(https:\/\/|\/(?!\/)|assets\/|blob:)/i.test(src) ? src.replace(/"/g, '%22') : null;
}

export function sanitizeArticle(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|template|noscript)[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\s*(\/?)\s*([a-z0-9]+)([^>]*)>/gi, (_m, slash: string, rawName: string, attrs: string) => {
      const name = rawName.toLowerCase();
      if (name === 'div') return slash ? '</p>' : '<p>';
      const tag = RENAME[name] ?? name;
      if (!ALLOWED.has(tag)) return '';
      if (slash) return tag === 'br' || tag === 'img' ? '' : `</${tag}>`;
      if (tag === 'a') {
        const href = safeHref(attr(attrs, 'href') ?? '');
        if (!href) return '<a>';
        return href.startsWith('/') ? `<a href="${href}">` : `<a href="${href}" rel="noopener noreferrer" target="_blank">`;
      }
      if (tag === 'img') {
        const src = safeSrc(attr(attrs, 'src') ?? '');
        return src ? `<img src="${src}" alt="${escapeAttr(attr(attrs, 'alt') ?? '')}" loading="lazy" />` : '';
      }
      return `<${tag}>`;
    })
    .replace(/<p>\s*<\/p>/g, '')
    .trim();
}

/** Ancien contenu en texte brut (champ `content` d'une `News`) : paragraphes séparés par des lignes vides. */
export function toArticleHtml(content: string | null | undefined): string {
  const text = (content ?? '').trim();
  if (!text) return '';
  if (/<(p|h2|h3|ul|ol|blockquote|br)\b/i.test(text)) return sanitizeArticle(text);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text.split(/\n\s*\n/).map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br />')}</p>`).join('');
}

const decode = (s: string) => s
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&amp;/g, '&');

/** Texte brut du contenu (meta description, temps de lecture, chapeau calculé). */
export function articleText(html: string | null | undefined): string {
  return decode(sanitizeArticle(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export interface TocEntry {
  id: string;
  level: 2 | 3;
  text: string;
}

const slug = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Entrées du sommaire, dans l'ordre des intertitres h2 / h3 du contenu nettoyé. Les identifiants
 * sont posés sur les titres dans le navigateur (`TableOfContents`), dans le même ordre.
 */
export function tocOf(html: string): TocEntry[] {
  const used = new Map<string, number>();
  const out: TocEntry[] = [];
  for (const m of html.matchAll(/<h([23])>([\s\S]*?)<\/h\1>/g)) {
    const text = decode(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const base = `section-${slug(text) || out.length + 1}`;
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    out.push({ id: n ? `${base}-${n + 1}` : base, level: Number(m[1]) as 2 | 3, text });
  }
  return out;
}

/** Temps de lecture en minutes (220 mots par minute, 1 minute au moins). */
export function readingMinutes(html: string | null | undefined): number {
  const words = articleText(html).split(' ').filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}
