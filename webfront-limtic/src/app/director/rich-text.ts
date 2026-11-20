/**
 * Nettoyage du « mot du directeur » par liste blanche, utilisable côté
 * serveur (sans DOM). Seules quelques balises de mise en forme sont gardées,
 * tous les attributs sont retirés sauf `href` (http, https, mailto) sur les
 * liens. Angular nettoie encore le résultat lors de la liaison [innerHTML].
 */
const ALLOWED = new Set(['p', 'br', 'h3', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'a']);
const RENAME: Record<string, string> = { b: 'strong', i: 'em', h1: 'h3', h2: 'h3', h4: 'h3' };

function safeHref(raw: string): string | null {
  const href = raw.trim().replace(/&amp;/g, '&');
  return /^(https?:\/\/|mailto:)/i.test(href) ? href.replace(/"/g, '%22') : null;
}

export function sanitizeRichText(html: string | null | undefined): string {
  if (!html) return '';
  const withoutBlocks = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|template)[\s\S]*?<\/\1\s*>/gi, '');

  return withoutBlocks
    .replace(/<\s*(\/?)\s*([a-z0-9]+)([^>]*)>/gi, (_m, slash: string, rawName: string, attrs: string) => {
      const name = rawName.toLowerCase();
      if (name === 'div') return slash ? '</p>' : '<p>';
      if (!ALLOWED.has(RENAME[name] ?? name)) return '';
      const tag = RENAME[name] ?? name;
      if (slash) return tag === 'br' ? '' : `</${tag}>`;
      if (tag === 'a') {
        const match = /href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
        const href = match ? safeHref(match[2] ?? match[3] ?? match[4] ?? '') : null;
        return href ? `<a href="${href}" rel="noopener noreferrer" target="_blank">` : '<a>';
      }
      return `<${tag}>`;
    })
    .replace(/<p>\s*<\/p>/g, '')
    .trim();
}

/** Texte brut (meta description, compteur). */
export function plainText(html: string | null | undefined): string {
  return sanitizeRichText(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
