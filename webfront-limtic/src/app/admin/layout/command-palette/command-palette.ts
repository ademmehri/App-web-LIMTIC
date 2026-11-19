import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, output, signal, viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { map, startWith } from 'rxjs';

import { Icon } from '../../../shared/icon/icon';
import { AdminSearch, SearchGroup, SearchHit, normalize } from '../../core/admin-search.service';

const GROUPS: SearchGroup[] = ['Pages', 'Membres', 'Publications', 'Événements'];
const PER_GROUP = 5;

@Component({
  selector: 'app-command-palette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './command-palette.html',
  styleUrl: './command-palette.css',
})
export class CommandPalette implements AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly previousFocus = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;

  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly active = signal(0);

  private readonly index = toSignal(
    inject(AdminSearch).index().pipe(map(hits => ({ hits, ready: true })), startWith({ hits: [] as SearchHit[], ready: false })),
    { requireSync: true },
  );
  protected readonly loading = computed(() => !this.index().ready);

  protected readonly groups = computed(() => {
    const terms = normalize(this.query().trim()).split(/\s+/).filter(Boolean);
    const all = this.index().hits;
    const matches = terms.length ? all.filter(h => terms.every(t => h.haystack.includes(t))) : all.filter(h => h.group === 'Pages');
    return GROUPS
      .map(group => ({ group, hits: matches.filter(h => h.group === group).slice(0, PER_GROUP) }))
      .filter(g => g.hits.length > 0);
  });
  protected readonly flat = computed(() => this.groups().flatMap(g => g.hits));

  ngAfterViewInit(): void {
    this.input().nativeElement.focus();
  }

  ngOnDestroy(): void {
    this.previousFocus?.focus?.();
  }

  protected onInput(value: string): void {
    this.query.set(value);
    this.active.set(0);
  }

  protected onKeydown(e: KeyboardEvent): void {
    const n = this.flat().length;
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); this.active.update(i => (i + 1) % n); this.scrollActive(); }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); this.active.update(i => (i - 1 + n) % n); this.scrollActive(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const hit = this.flat()[this.active()];
      if (hit) this.go(hit);
    } else if (e.key === 'Escape') { e.preventDefault(); this.closed.emit(); }
    else if (e.key === 'Tab') e.preventDefault();
  }

  protected indexOf(hit: SearchHit): number {
    return this.flat().indexOf(hit);
  }

  protected go(hit: SearchHit): void {
    this.closed.emit();
    this.router.navigate([hit.link], { queryParams: hit.query ?? {} });
  }

  private scrollActive(): void {
    queueMicrotask(() => document.getElementById(`cp-opt-${this.active()}`)?.scrollIntoView({ block: 'nearest' }));
  }
}
