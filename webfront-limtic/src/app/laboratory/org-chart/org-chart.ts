import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, PLATFORM_ID, afterNextRender, effect, inject, input, signal, viewChild,
} from '@angular/core';
import { NgTemplateOutlet, isPlatformBrowser } from '@angular/common';

import { Icon, IconName } from '../../shared/icon/icon';
import { OrgChartNode } from '../org-chart-node/org-chart-node';
import { OrgData } from './org-chart.model';

type View = 'liste' | 'grille' | 'organigramme';
const VIEWS: { key: View; label: string; icon: IconName }[] = [
  { key: 'liste', label: 'Liste', icon: 'list' },
  { key: 'grille', label: 'Grille', icon: 'grid' },
  { key: 'organigramme', label: 'Organigramme', icon: 'orgchart' },
];

/**
 * Organisation du laboratoire : direction, responsables d'axes et membres de chaque axe.
 * Vue Organigramme (arbre navigable au clavier, flèches haut/bas, Début/Fin), Grille ou Liste.
 * Sous 768 px, l'arbre est remplacé par la liste indentée.
 */
@Component({
  selector: 'app-org-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, Icon, OrgChartNode],
  templateUrl: './org-chart.html',
  styleUrls: ['./org-chart.css', './org-chart-tree.css', './org-chart-views.css'],
})
export class OrgChart {
  readonly data = input.required<OrgData>();

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly tree = viewChild<ElementRef<HTMLElement>>('tree');
  private readonly injector = inject(Injector);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly views = VIEWS;
  protected readonly view = signal<View>('organigramme');
  protected readonly focused = signal<string | null>(null);
  protected readonly openDocs = signal<ReadonlySet<string>>(new Set());

  constructor() {
    effect(() => {
      this.view();
      this.data();
      if (!this.isBrowser) return;
      afterNextRender(() => {
        const el = this.scroller()?.nativeElement;
        if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
        this.resetRoving();
      }, { injector: this.injector });
    });
  }

  protected toggleDocs(slug: string): void {
    this.openDocs.update(s => {
      const next = new Set(s);
      if (next.has(slug)) next.delete(slug); else next.add(slug);
      return next;
    });
    afterNextRender(() => this.resetRoving(), { injector: this.injector });
  }

  /** Met en évidence un axe et fait défiler l'arbre jusqu'à lui. */
  protected focusAxis(slug: string): void {
    this.focused.set(this.focused() === slug ? null : slug);
    if (this.view() !== 'organigramme' && this.view() !== 'grille') this.view.set('organigramme');
    afterNextRender(() => {
      const group = document.getElementById(`org-${slug}`);
      group?.scrollIntoView({ behavior: this.motion(), block: 'nearest', inline: 'center' });
    }, { injector: this.injector });
  }

  /** Arbre : un seul élément focalisable à la fois (tabindex itinérant). */
  protected onTreeKey(event: KeyboardEvent): void {
    const items = this.items();
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.moveTo(items[Math.max(0, Math.min(items.length - 1, next))]);
  }

  protected onTreeFocus(event: FocusEvent): void {
    const t = event.target as HTMLElement;
    if (t.hasAttribute('data-node')) this.moveTo(t, false);
  }

  private moveTo(el: HTMLElement, focus = true): void {
    for (const it of this.items()) it.tabIndex = it === el ? 0 : -1;
    if (focus) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ behavior: this.motion(), block: 'nearest', inline: 'nearest' });
    }
  }

  private resetRoving(): void {
    const items = this.items();
    if (items.length && !items.some(i => i.tabIndex === 0)) items[0].tabIndex = 0;
  }

  private items(): HTMLElement[] {
    return [...(this.tree()?.nativeElement.querySelectorAll<HTMLElement>('[data-node]') ?? [])];
  }

  private motion(): ScrollBehavior {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
}
