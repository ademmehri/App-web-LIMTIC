import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, inject, input, output, signal, viewChild,
} from '@angular/core';
import { Icon } from '../icon/icon';
import { ExportFormat } from '../../publications/publication-export';

let uid = 0;

/** Bouton « Exporter ▾ » : BibTeX ou CSV. Menu ARIA utilisable au clavier (flèches, Échap). */
@Component({
  selector: 'app-export-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { '(document:click)': 'onDocumentClick($event)' },
  template: `
    <button #trigger type="button" class="trigger" aria-haspopup="menu" [attr.aria-expanded]="open()" [attr.aria-controls]="id"
            [attr.aria-label]="busy() ? 'Préparation du fichier en cours' : 'Exporter ' + scope()" [disabled]="busy() || !count()"
            (click)="toggle()" (keydown.arrowdown)="show($event)">
      @if (busy()) { <span class="spinner" aria-hidden="true"></span> Préparation… }
      @else { <app-icon name="download" [size]="16" /> Exporter <app-icon class="trigger__chevron" name="chevron" [size]="14" /> }
    </button>
    @if (open()) {
      <ul #menu class="menu" role="menu" [id]="id" [attr.aria-label]="'Exporter ' + scope()" (keydown)="onKeydown($event)">
        <li role="none">
          <button type="button" role="menuitem" tabindex="-1" class="menu__item" (click)="choose('bibtex')">
            <strong>BibTeX</strong> <span>.bib</span>
          </button>
        </li>
        <li role="none">
          <button type="button" role="menuitem" tabindex="-1" class="menu__item" (click)="choose('csv')">
            <strong>CSV</strong> <span>.csv, pour Excel</span>
          </button>
        </li>
        <li class="menu__note" role="none">{{ count() }} publication{{ count() > 1 ? 's' : '' }}</li>
      </ul>
    }
    <span class="visually-hidden" role="status">{{ busy() ? 'Préparation du fichier…' : '' }}</span>
  `,
  styleUrl: './export-menu.css',
})
export class ExportMenu {
  /** Nombre de publications exportées (liste filtrée complète). */
  readonly count = input.required<number>();
  readonly busy = input(false);
  /** Complément du libellé accessible : « les 42 résultats ». */
  readonly scope = input('la liste');
  readonly export = output<ExportFormat>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');

  protected readonly id = `export-menu-${++uid}`;
  protected readonly open = signal(false);

  protected toggle(): void {
    if (this.open()) this.open.set(false);
    else this.show();
  }

  protected show(event?: Event): void {
    event?.preventDefault();
    this.open.set(true);
    afterNextRender(() => this.items()[0]?.focus(), { injector: this.injector });
  }

  protected choose(format: ExportFormat): void {
    this.open.set(false);
    this.trigger().nativeElement.focus();
    this.export.emit(format);
  }

  private items(): HTMLButtonElement[] {
    return [...(this.menu()?.nativeElement.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
  }

  protected onKeydown(event: KeyboardEvent): void {
    const items = this.items();
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      items[(i + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.open.set(false);
      this.trigger().nativeElement.focus();
    } else if (event.key === 'Tab') {
      this.open.set(false);
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
}
