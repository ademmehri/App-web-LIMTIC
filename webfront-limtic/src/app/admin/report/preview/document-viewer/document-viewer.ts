import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, afterNextRender, computed, effect, inject, input, model, signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/icon/icon';
import { BudgetLine, ReportPreviewData, SectionCode, SectionRow } from '../../../../models/report.model';
import { DocPage } from '../../../../report/report-document';
import { maskCin } from '../../../../report/report-output';
import { ColumnDef, SECTION_CONFIG, SUMMARY_LINE } from '../../../../report/report-sections.config';
import { plural } from '../../report-format';

export const ZOOMS = [50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150] as const;
export type Zoom = (typeof ZOOMS)[number];

const DAY = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const MONEY = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/**
 * Le document, page A4 par page A4, construit avec le gabarit de la génération (`report-document.ts`).
 * Pages chargées à l'approche du viewport ; valeurs surlignées au survol, chaque ligne mène à sa source.
 * Clavier : Page suivante / Page précédente, Début / Fin.
 */
@Component({
  selector: 'app-document-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './document-viewer.html',
  styleUrls: ['./document-viewer.css', './document-page.css'],
})
export class DocumentViewer {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private observer: IntersectionObserver | null = null;

  readonly pages = input.required<DocPage[]>();
  readonly data = input.required<ReportPreviewData>();
  readonly draft = input(true);
  readonly watermark = input(true);
  readonly withCin = input(false);
  readonly current = model(1);

  protected readonly zoom = signal<Zoom>(100);
  protected readonly fullscreen = signal(false);
  protected readonly zooms = ZOOMS;

  protected readonly total = computed(() => this.pages().length);
  protected readonly rowsTotal = computed(() => this.pages().reduce((n, p) => n + p.rows, 0));
  protected readonly status = computed(() => `Page ${this.current()} sur ${this.total()}`);
  protected readonly rowsText = computed(() => plural(this.rowsTotal(), 'ligne', 'lignes'));
  protected readonly zoomIndex = computed(() => ZOOMS.indexOf(this.zoom()));
  protected readonly identity = computed(() => this.data().identite);

  constructor() {
    afterNextRender(() => {
      this.observer = new IntersectionObserver(entries => {
        const best = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const n = Number((best?.target as HTMLElement | undefined)?.dataset['page']);
        if (n) this.current.set(n);
      }, { root: this.scroller(), threshold: [0.35, 0.6] });
      this.observe();
      document.addEventListener('fullscreenchange', this.onFullscreen);
    });
    effect(() => {
      this.pages();
      if (this.browser) setTimeout(() => this.observe());
    });
    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      if (this.browser) document.removeEventListener('fullscreenchange', this.onFullscreen);
    });
  }

  /** Fait défiler jusqu'à une page (miniature, clavier). */
  goTo(n: number): void {
    const target = Math.min(this.total(), Math.max(1, n));
    this.current.set(target);
    this.host.nativeElement.querySelector<HTMLElement>(`.page[data-page="${target}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected onKey(e: KeyboardEvent): void {
    const map: Record<string, number> = { PageDown: this.current() + 1, PageUp: this.current() - 1, Home: 1, End: this.total() };
    if (!(e.key in map) || e.target !== e.currentTarget) return;
    e.preventDefault();
    this.goTo(map[e.key]);
  }

  protected setZoom(i: number): void {
    this.zoom.set(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, i))]);
  }

  protected toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void this.host.nativeElement.requestFullscreen?.();
  }

  // ── Valeurs du document ────────────────────────────────────────────
  protected cell(r: SectionRow, c: ColumnDef): string {
    const v = r.cellules[c.key];
    switch (c.kind) {
      case 'cin': return this.withCin() ? v ?? '' : maskCin(v);
      case 'date': return v ? DAY.format(new Date(`${v.slice(0, 10)}T12:00:00`)) : '';
      case 'file': return r.pieceJointe || v ? 'Jointe' : '';
      default: return v ?? '';
    }
  }

  protected join(...values: (string | null | undefined)[]): string {
    return values.filter(Boolean).join(' · ');
  }

  protected money(v: number | null): string {
    return v === null ? '' : MONEY.format(v);
  }

  protected rest(b: BudgetLine): string {
    return b.alloue === null || b.engage === null ? '' : MONEY.format(b.alloue - b.engage);
  }

  protected budgetTotal(lines: BudgetLine[], key: 'alloue' | 'engage'): string {
    return lines.some(l => l[key] === null) ? '' : MONEY.format(lines.reduce((n, l) => n + (l[key] ?? 0), 0));
  }

  protected sectionTitle(code: SectionCode): string {
    return SECTION_CONFIG.get(code)!.titre;
  }

  protected lineLabel(code: string): string {
    return SUMMARY_LINE.get(code)!.intitule;
  }

  protected rowLink(r: SectionRow): (string | number)[] {
    return ['/admin/rapport', this.data().annee, 'formulaires', r.code];
  }

  private scroller(): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>('.scroller');
  }

  private observe(): void {
    if (!this.observer) return;
    this.observer.disconnect();
    this.host.nativeElement.querySelectorAll('.page').forEach(el => this.observer!.observe(el));
  }

  private readonly onFullscreen = () => this.fullscreen.set(document.fullscreenElement === this.host.nativeElement);
}
