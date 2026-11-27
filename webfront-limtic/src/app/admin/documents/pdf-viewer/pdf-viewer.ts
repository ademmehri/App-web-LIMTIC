import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, model, output, signal,
  untracked, viewChild, viewChildren,
} from '@angular/core';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';

import { Icon } from '../../../shared/icon/icon';
import { PdfFiles } from '../pdf/pdf-files.service';

const MIN = 0.5;
const MAX = 3;
const THUMBS_MAX = 80;

/**
 * Lecteur PDF intégré (pdf.js, navigateur uniquement) : miniatures repliables, page précédente/suivante,
 * zoom, surlignage du terme cherché. Clavier : flèches ou Page préc./suiv., Début/Fin, + / − / 0.
 */
@Component({
  selector: 'app-pdf-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './pdf-viewer.html',
  styleUrls: ['./pdf-viewer.css', './pdf-viewer-toolbar.css'],
})
export class PdfViewer {
  private readonly files = inject(PdfFiles);

  readonly documentId = input.required<number>();
  readonly page = model(1);
  readonly term = input('');
  /** Faux pendant l'extraction ou après un échec : rien n'est téléchargé. */
  readonly enabled = input(true);
  readonly closable = input(false);

  readonly closed = output<void>();

  protected readonly state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  protected readonly count = signal(0);
  protected readonly zoom = signal<'fit' | number>('fit');
  protected readonly scale = signal(1);
  protected readonly thumbsOpen = signal(false);
  protected readonly pages = computed(() => Array.from({ length: Math.min(this.count(), THUMBS_MAX) }, (_, i) => i + 1));
  protected readonly percent = computed(() => Math.round(this.scale() * 100));

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly thumbs = viewChildren<ElementRef<HTMLCanvasElement>>('thumb');

  private pdf: PDFDocumentProxy | null = null;
  private task: RenderTask | null = null;
  private width = 0;
  private readonly drawn = new Set<number>();

  constructor() {
    const destroyRef = inject(DestroyRef);

    effect(() => {
      const id = this.documentId();
      if (!this.enabled() || !this.files.available) return;
      untracked(() => void this.open(id));
    });

    effect(() => {
      const page = this.page();
      const zoom = this.zoom();
      const term = this.term();
      const canvas = this.canvas();
      if (this.state() !== 'ready' || !canvas) return;
      untracked(() => void this.render(page, zoom, term, canvas.nativeElement));
    });

    effect(() => {
      const list = this.thumbs();
      if (this.thumbsOpen() && this.state() === 'ready') untracked(() => void this.drawThumbs(list.map(t => t.nativeElement)));
    });

    effect(onCleanup => {
      const stage = this.stage()?.nativeElement;
      if (!stage || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => {
        const w = Math.round(entry.contentRect.width);
        if (Math.abs(w - this.width) < 8) return;
        this.width = w;
        if (this.zoom() === 'fit' && this.state() === 'ready') this.rerender();
      });
      observer.observe(stage);
      onCleanup(() => observer.disconnect());
    });

    destroyRef.onDestroy(() => {
      this.task?.cancel();
      void this.pdf?.destroy();
    });
  }

  protected go(n: number): void {
    const target = Math.min(Math.max(1, n), this.count() || 1);
    if (target !== this.page()) this.page.set(target);
  }

  protected zoomBy(factor: number): void {
    this.zoom.set(Math.min(MAX, Math.max(MIN, Math.round(this.scale() * factor * 100) / 100)));
  }

  protected onKey(e: KeyboardEvent): void {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    const map: Record<string, () => void> = {
      ArrowLeft: () => this.go(this.page() - 1), PageUp: () => this.go(this.page() - 1),
      ArrowRight: () => this.go(this.page() + 1), PageDown: () => this.go(this.page() + 1),
      Home: () => this.go(1), End: () => this.go(this.count()),
      '+': () => this.zoomBy(1.2), '=': () => this.zoomBy(1.2), '-': () => this.zoomBy(1 / 1.2), '0': () => this.zoom.set('fit'),
    };
    const run = map[e.key];
    if (!run) return;
    e.preventDefault();
    run();
  }

  protected onPageInput(input: HTMLInputElement): void {
    const n = Number.parseInt(input.value, 10);
    if (Number.isFinite(n)) this.go(n);
    input.value = String(this.page());
  }

  protected retry(): void {
    this.files.forget(this.documentId());
    void this.open(this.documentId());
  }

  private async open(id: number): Promise<void> {
    this.state.set('loading');
    this.task?.cancel();
    void this.pdf?.destroy();
    this.pdf = null;
    this.drawn.clear();
    try {
      const pdf = await this.files.open(id);
      if (id !== this.documentId()) { void pdf.destroy(); return; }
      this.pdf = pdf;
      this.count.set(pdf.numPages);
      if (this.page() > pdf.numPages) this.page.set(1);
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  private rerender(): void {
    const canvas = this.canvas()?.nativeElement;
    if (canvas) void this.render(this.page(), this.zoom(), this.term(), canvas);
  }

  private async render(n: number, zoom: 'fit' | number, term: string, canvas: HTMLCanvasElement): Promise<void> {
    const pdf = this.pdf;
    if (!pdf) return;
    try {
      const page = await pdf.getPage(Math.min(Math.max(1, n), pdf.numPages));
      const base = page.getViewport({ scale: 1 });
      const available = (this.stage()?.nativeElement.clientWidth ?? base.width) - 48;
      const scale = zoom === 'fit' ? Math.min(MAX, Math.max(MIN, available / base.width)) : zoom;
      this.scale.set(scale);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: scale * dpr });
      this.task?.cancel();
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
      this.task = page.render({ canvas, viewport });
      await this.task.promise;
      if (term) await this.highlight(page, viewport, term, canvas);
    } catch (err) {
      if ((err as { name?: string })?.name !== 'RenderingCancelledException') this.state.set('error');
    }
  }

  /** Surligne les occurrences du terme directement sur la page rendue. */
  private async highlight(page: PDFPageProxy, viewport: ReturnType<PDFPageProxy['getViewport']>, term: string, canvas: HTMLCanvasElement): Promise<void> {
    const { Util } = await this.files.pdfjs();
    const content = await page.getTextContent();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const needle = term.toLowerCase();
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgb(250 214 90 / 0.55)';
    for (const item of content.items) {
      if (!('str' in item) || !item.str) continue;
      const hay = item.str.toLowerCase();
      let at = hay.indexOf(needle);
      if (at < 0) continue;
      const tx = Util.transform(viewport.transform, item.transform);
      const height = Math.hypot(tx[2], tx[3]);
      const width = item.width * viewport.scale;
      while (at >= 0) {
        const x = tx[4] + (width * at) / hay.length;
        ctx.fillRect(x, tx[5] - height * 0.95, (width * needle.length) / hay.length, height * 1.2);
        at = hay.indexOf(needle, at + needle.length);
      }
    }
    ctx.restore();
  }

  private async drawThumbs(canvases: HTMLCanvasElement[]): Promise<void> {
    for (const [i, canvas] of canvases.entries()) {
      const n = i + 1;
      if (this.drawn.has(n) || !this.pdf) continue;
      this.drawn.add(n);
      try {
        const page = await this.pdf.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 160 / base.width });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        await page.render({ canvas, viewport }).promise;
      } catch {
        this.drawn.delete(n);
      }
    }
  }
}
