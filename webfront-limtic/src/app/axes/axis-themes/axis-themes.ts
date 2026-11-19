import { ChangeDetectionStrategy, Component, ElementRef, computed, input, signal, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AxisPublication, AxisTheme } from '../../models/axis.model';
import { yearOf } from '../../researchers/researcher-labels';
import { countLabel } from '../axis-labels';

/** Thématiques : onglets verticaux (motif ARIA tablist), sans défilement automatique. */
@Component({
  selector: 'app-axis-themes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './axis-themes.html',
  styleUrl: './axis-themes.css',
  host: { role: 'region', 'aria-labelledby': 'themes-title' },
})
export class AxisThemes {
  readonly themes = input.required<AxisTheme[]>();
  readonly publications = input<AxisPublication[]>([]);

  private readonly tabs = viewChildren<ElementRef<HTMLButtonElement>>('tab');
  protected readonly active = signal(0);
  protected readonly yearOf = yearOf;

  protected readonly sorted = computed(() => [...this.themes()].sort((a, b) => a.ordre - b.ordre));
  protected readonly current = computed(() => this.sorted()[Math.min(this.active(), this.sorted().length - 1)]);
  protected readonly recent = computed(() =>
    this.publications().filter(p => p.sousTheme === this.current()?.slug).slice(0, 2));
  protected readonly pubCount = computed(() =>
    countLabel(this.current()?.nbPublications ?? 0, 'publication liée', 'publications liées'));

  protected number(i: number): string {
    return String(i + 1).padStart(2, '0');
  }

  protected onKeydown(event: KeyboardEvent, i: number): void {
    const last = this.sorted().length - 1;
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = (next + last + 1) % (last + 1);
    this.active.set(target);
    this.tabs()[target]?.nativeElement.focus();
  }
}
