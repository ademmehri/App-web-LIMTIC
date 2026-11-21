import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, PLATFORM_ID, afterNextRender, computed, effect, inject, input, signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { ResearchProject, WorkPackage } from '../../models/project.model';
import { STATUS_LABEL, longDate, numericDate, wpStatus } from '../project-utils';

/** Échelle minimale : celle de la frise des encadrements (feuille de style partagée). */
const PX_PER_YEAR = 168;
const ROW_HEIGHT = 64;
const AXIS_HEIGHT = 40;
const BAR_MIN_WIDTH = 120;

interface Bar {
  lot: WorkPackage;
  left: number;
  width: number;
  top: number;
  status: 'A_VENIR' | 'EN_COURS' | 'TERMINE';
  marks: { id: number; x: number; label: string }[];
}

/**
 * Onglet « Calendrier » : un lot de travail par ligne sur la durée du projet, avec le repère
 * « Aujourd'hui » et les échéances des livrables publics. Sous 768 px, une liste le remplace.
 */
@Component({
  selector: 'app-project-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-timeline.html',
  styleUrls: ['../../researchers/supervisions/supervision-timeline/supervision-timeline.css', './project-timeline.css'],
})
export class ProjectTimeline {
  readonly project = input.required<ResearchProject>();
  readonly now = input.required<Date>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly statusLabel = STATUS_LABEL;
  protected readonly numericDate = numericDate;
  protected readonly longDate = longDate;
  protected readonly tip = signal<{ bar: Bar; x: number; y: number } | null>(null);
  /** Élargie pour occuper toute la largeur disponible (mesurée dans le navigateur). */
  protected readonly pxPerYear = signal(PX_PER_YEAR);

  private readonly lots = computed(() => this.project().lots.filter(l => l.debut && l.fin));
  private readonly firstYear = computed(() => Number(this.project().dateDebut.slice(0, 4)));
  protected readonly years = computed(() => {
    const p = this.project();
    const last = Math.max(Number((p.dateFin ?? p.dateDebut).slice(0, 4)), ...this.lots().map(l => Number(l.fin!.slice(0, 4))));
    const out: number[] = [];
    for (let y = this.firstYear(); y <= last; y++) out.push(y);
    return out;
  });
  protected readonly width = computed(() => this.years().length * this.pxPerYear());
  protected readonly todayX = computed(() => {
    const x = this.x(this.now());
    return x >= 0 && x <= this.width() ? x : null;
  });
  protected readonly bars = computed<Bar[]>(() => this.lots().map((lot, i) => {
    const left = this.x(new Date(lot.debut!));
    const width = Math.max(this.x(new Date(lot.fin!)) - left, BAR_MIN_WIDTH);
    return {
      lot, left, width, top: AXIS_HEIGHT + 12 + i * ROW_HEIGHT, status: wpStatus(lot, this.now()),
      marks: lot.livrables.filter(d => d.echeance).map(d => ({
        id: d.id, x: left + Math.min(Math.max(this.x(new Date(d.echeance!)) - left, 6), width - 6), label: d.titre,
      })),
    };
  }));
  protected readonly height = computed(() => AXIS_HEIGHT + 12 + this.bars().length * ROW_HEIGHT + 20);

  constructor() {
    effect(() => {
      this.bars();
      if (!this.isBrowser) return;
      afterNextRender(() => {
        const el = this.scroller()?.nativeElement;
        if (el) this.pxPerYear.set(Math.max(PX_PER_YEAR, Math.floor((el.clientWidth - 2) / this.years().length)));
        const x = this.todayX();
        if (el && x !== null) el.scrollLeft = Math.max(0, x - el.clientWidth * 0.6);
      }, { injector: this.injector });
    });
  }

  protected yearX(year: number): number {
    return (year - this.firstYear()) * this.pxPerYear();
  }

  protected describe(b: Bar): string {
    const l = b.lot;
    const pct = l.avancement !== null ? `, ${l.avancement} % réalisés` : '';
    return `${l.code ? l.code + ' : ' : ''}${l.titre}, du ${longDate(l.debut!)} au ${longDate(l.fin!)}, ${STATUS_LABEL[b.status].toLowerCase()}${pct}`;
  }

  protected showTip(event: Event, bar: Bar): void {
    if (!this.isBrowser) return;
    const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const box = this.host.nativeElement.getBoundingClientRect();
    const x = Math.min(Math.max(r.left - box.left, 0), Math.max(0, box.width - 300));
    this.tip.set({ bar, x, y: r.bottom - box.top + 8 });
  }

  protected hideTip(): void {
    this.tip.set(null);
  }

  private x(date: Date): number {
    const start = new Date(date.getFullYear(), 0, 1).getTime();
    const end = new Date(date.getFullYear() + 1, 0, 1).getTime();
    return (date.getFullYear() - this.firstYear() + (date.getTime() - start) / (end - start)) * this.pxPerYear();
  }
}
