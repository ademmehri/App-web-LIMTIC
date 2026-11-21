import {
  ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, inject, input, signal,
} from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { TocEntry } from '../../news/news-rich-text';

const LINK_ICON = 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1';

/**
 * Sommaire d'une page légale (sections h2 numérotées) : entrée en cours surlignée, fine barre de
 * progression de lecture, ancre copiable posée sur chaque titre. Calculs dans le navigateur
 * uniquement ; sous 1024 px, menu repliable au-dessus du texte.
 */
@Component({
  selector: 'app-legal-toc',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './legal-toc.html',
  styleUrl: './legal-toc.css',
})
export class LegalToc {
  private readonly doc = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly entries = input.required<TocEntry[]>();
  readonly target = input.required<HTMLElement>();

  protected readonly open = signal(false);
  protected readonly active = signal<string | null>(null);
  protected readonly status = signal('');

  private observer: IntersectionObserver | null = null;
  private frame = 0;
  private statusTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterRenderEffect(() => {
      const entries = this.entries();
      const root = this.target();
      this.observer?.disconnect();
      const headings = Array.from(root.querySelectorAll<HTMLElement>('h2')).filter(h => h.textContent?.trim());
      headings.forEach((h, i) => {
        const e = entries[i];
        if (!e) return;
        h.id = e.id;
        h.tabIndex = -1;
        if (!h.querySelector('.legal-anchor')) h.append(this.anchor(e));
      });
      if (!headings.length || typeof IntersectionObserver === 'undefined') return;
      const visible = new Set<string>();
      this.observer = new IntersectionObserver(changes => {
        for (const c of changes) {
          if (c.isIntersecting) visible.add(c.target.id);
          else visible.delete(c.target.id);
        }
        const first = entries.find(e => visible.has(e.id));
        const above = headings.filter(h => h.getBoundingClientRect().top < 140).pop();
        const id = first?.id ?? above?.id ?? null;
        if (id) this.active.set(id);
      }, { rootMargin: '-96px 0px -60% 0px' });
      headings.forEach(h => this.observer!.observe(h));
      this.measure();
    });

    const onScroll = () => { if (!this.frame) this.frame = requestAnimationFrame(() => this.measure()); };
    afterNextRender(() => this.doc.defaultView?.addEventListener('scroll', onScroll, { passive: true }));
    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      this.doc.defaultView?.removeEventListener('scroll', onScroll);
      if (this.frame) cancelAnimationFrame(this.frame);
      clearTimeout(this.statusTimer);
    });
  }

  protected go(event: MouseEvent, id: string): void {
    const el = this.target().querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!el) return;
    event.preventDefault();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
    history.replaceState(history.state, '', `#${id}`);
    this.active.set(id);
    this.open.set(false);
  }

  /** Barre de progression : part du texte déjà parcourue. */
  private measure(): void {
    this.frame = 0;
    const bar = this.host.querySelector<HTMLElement>('.toc__progress-bar');
    const view = this.doc.defaultView;
    if (!bar || !view) return;
    const r = this.target().getBoundingClientRect();
    const total = r.height - view.innerHeight * 0.5;
    const ratio = total > 0 ? Math.min(1, Math.max(0, (view.innerHeight * 0.3 - r.top) / total)) : 1;
    bar.style.transform = `scaleX(${ratio.toFixed(3)})`;
  }

  private anchor(e: TocEntry): HTMLButtonElement {
    const btn = this.doc.createElement('button');
    btn.type = 'button';
    btn.className = 'legal-anchor';
    btn.setAttribute('aria-label', `Copier le lien vers la section « ${e.text} »`);
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = this.doc.createElementNS(svgNs, 'svg');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.9');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const path = this.doc.createElementNS(svgNs, 'path');
    path.setAttribute('d', LINK_ICON);
    svg.append(path);
    btn.append(svg);
    btn.addEventListener('click', ev => {
      ev.stopPropagation();
      const url = `${this.doc.location.origin}${this.doc.location.pathname}#${e.id}`;
      navigator.clipboard?.writeText(url).then(() => this.announce('Lien de la section copié.'), () => this.announce('Copie impossible.'));
      history.replaceState(history.state, '', `#${e.id}`);
    });
    return btn;
  }

  private announce(text: string): void {
    this.status.set(text);
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => this.status.set(''), 2500);
  }
}
