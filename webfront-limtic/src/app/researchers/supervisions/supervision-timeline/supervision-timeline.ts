import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, PLATFORM_ID, afterNextRender, computed, effect, inject, input,
  signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';

import { Supervision } from '../../../models/researcher.model';
import { ResearcherAvatar } from '../../researcher-avatar/researcher-avatar';
import {
  ROLE_LABEL, TYPE_LABEL, describe, endDate, formatDateFr, fullName, startDate, studentLink,
} from '../supervision-utils';

const PX_PER_YEAR = 168;
const ROW_HEIGHT = 64;
const AXIS_HEIGHT = 40;
const BAR_MIN_WIDTH = 196;
const BAR_GAP = 12;

interface Bar {
  s: Supervision;
  left: number;
  width: number;
  top: number;
  ongoing: boolean;
}

interface Tip {
  s: Supervision;
  x: number;
  y: number;
}

/**
 * Vue « Frise » : une barre par encadrement, de l'inscription à la soutenance
 * (ou à aujourd'hui), rangées sur des lignes sans chevauchement.
 * Sous 768 px, et pour les lecteurs d'écran, une liste chronologique la remplace.
 */
@Component({
  selector: 'app-supervision-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResearcherAvatar],
  templateUrl: './supervision-timeline.html',
  styleUrls: ['./supervision-timeline.css', './supervision-timeline-list.css'],
})
export class SupervisionTimeline {
  readonly items = input.required<Supervision[]>();
  readonly today = input.required<Date>();

  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly tip = signal<Tip | null>(null);
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly fullName = fullName;
  protected readonly formatDateFr = formatDateFr;
  protected readonly describe = describe;

  private readonly firstYear = computed(() =>
    Math.min(this.today().getFullYear(), ...this.items().map(s => startDate(s).getFullYear())));
  protected readonly years = computed(() => {
    const out: number[] = [];
    for (let y = this.firstYear(); y <= this.today().getFullYear() + 1; y++) out.push(y);
    return out;
  });
  protected readonly width = computed(() => this.years().length * PX_PER_YEAR);
  protected readonly todayX = computed(() => this.x(this.today()));

  protected readonly bars = computed<Bar[]>(() => {
    const today = this.today();
    const sorted = [...this.items()].sort((a, b) => startDate(a).getTime() - startDate(b).getTime());
    const laneEnds: number[] = [];
    return sorted.map(s => {
      const left = this.x(startDate(s));
      const width = Math.max(this.x(endDate(s, today)) - left, BAR_MIN_WIDTH);
      let lane = laneEnds.findIndex(end => end + BAR_GAP <= left);
      if (lane === -1) lane = laneEnds.push(0) - 1;
      laneEnds[lane] = left + width;
      return { s, left, width, top: AXIS_HEIGHT + 12 + lane * ROW_HEIGHT, ongoing: s.statut === 'EN_COURS' };
    });
  });
  protected readonly height = computed(() =>
    Math.max(...this.bars().map(b => b.top), AXIS_HEIGHT) + ROW_HEIGHT + 32);

  /** Liste chronologique groupée par année d'inscription. */
  protected readonly groups = computed(() => {
    const map = new Map<number, Supervision[]>();
    for (const b of this.bars()) {
      const y = b.s.anneePremiereInscription;
      map.set(y, [...(map.get(y) ?? []), b.s]);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([year, items]) => ({ year, items }));
  });

  constructor() {
    // À l'ouverture, l'année en cours est visible (calcul côté navigateur uniquement)
    effect(() => {
      this.items();
      if (!this.isBrowser) return;
      afterNextRender(() => {
        const el = this.scroller()?.nativeElement;
        if (el) el.scrollLeft = Math.max(0, this.todayX() - el.clientWidth * 0.85);
      }, { injector: this.injector });
    });
  }

  protected coNames(s: Supervision): string {
    return s.coEncadrants.map(fullName).join(', ');
  }

  protected yearX(year: number): number {
    return (year - this.firstYear()) * PX_PER_YEAR;
  }

  protected showTip(event: Event, s: Supervision): void {
    if (!this.isBrowser) return;
    const bar = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const box = this.host.nativeElement.getBoundingClientRect();
    const tipWidth = 300;
    const x = Math.min(Math.max(bar.left - box.left, 0), Math.max(0, box.width - tipWidth));
    this.tip.set({ s, x, y: bar.bottom - box.top + 8 });
  }

  protected hideTip(): void {
    this.tip.set(null);
  }

  protected readonly studentLink = studentLink;

  protected open(s: Supervision): void {
    const link = studentLink(s);
    if (link) this.router.navigate(link);
  }

  private x(date: Date): number {
    const start = new Date(date.getFullYear(), 0, 1).getTime();
    const end = new Date(date.getFullYear() + 1, 0, 1).getTime();
    const fraction = (date.getTime() - start) / (end - start);
    return (date.getFullYear() - this.firstYear() + fraction) * PX_PER_YEAR;
  }
}
