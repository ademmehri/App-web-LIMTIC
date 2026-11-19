import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { Icon } from '../../shared/icon/icon';
import { HighlightText } from '../highlight-text';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { gradeLabel } from '../../researchers/researcher-labels';
import { PublicationSearchService } from '../../services/publication-search.service';
import { AuthorIndex } from '../author-match';
import { RecentSearches } from '../recent-searches';
import { TextSegment, highlight, queryTerms } from '../text-utils';

interface Option {
  id: string;
  group: 'recent' | 'publication' | 'auteur' | 'motcle';
  label: string;
  segments: TextSegment[];
  value: string;
  meta?: string;
  person?: { prenom: string; nom: string; photoUrl: string | null };
}

const GROUP_LABELS: Record<Option['group'], string> = {
  recent: 'Recherches récentes',
  publication: 'Publications',
  auteur: 'Auteurs',
  motcle: 'Mots-clés',
};
const MAX_SUGGESTIONS = 8;
const DEBOUNCE_MS = 200;

/**
 * Barre de recherche avec autocomplétion (motif ARIA combobox + listbox).
 * Les publications et auteurs ouvrent directement leur page ; les
 * mots-clés et recherches récentes lancent une recherche.
 */
@Component({
  selector: 'app-search-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ResearcherAvatar, HighlightText],
  templateUrl: './search-bar.html',
  styleUrls: ['./search-bar.css', './search-bar-suggest.css'],
  host: {
    '[class.search-bar--compact]': 'compact()',
    '(document:keydown)': 'onDocumentKeydown($event)',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class SearchBar {
  readonly query = input('');
  readonly compact = input(false);
  readonly authors = input<AuthorIndex | null>(null);
  /** Recherche validée (nom distinct de l'événement DOM natif « search »). */
  readonly submitted = output<string>();

  private readonly service = inject(PublicationSearchService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly inputEl = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly value = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(-1);
  protected readonly options = signal<Option[]>([]);
  protected readonly showingRecent = computed(() => this.options()[0]?.group === 'recent');

  protected readonly groups = computed(() => {
    const groups: { key: Option['group']; label: string; items: { option: Option; index: number }[] }[] = [];
    this.options().forEach((option, index) => {
      let g = groups.find(x => x.key === option.group);
      if (!g) groups.push(g = { key: option.group, label: GROUP_LABELS[option.group], items: [] });
      g.items.push({ option, index });
    });
    return groups;
  });
  protected readonly activeId = computed(() => this.options()[this.active()]?.id ?? null);

  private timer: ReturnType<typeof setTimeout> | undefined;
  private request: Subscription | undefined;

  constructor() {
    effect(() => this.value.set(this.query()));
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.request?.unsubscribe();
    });
  }

  focus(): void {
    this.inputEl().nativeElement.focus();
  }

  protected onInput(text: string): void {
    this.value.set(text);
    this.active.set(-1);
    clearTimeout(this.timer);
    if (text.trim().length < 2) {
      this.request?.unsubscribe();
      this.showRecent();
      return;
    }
    this.timer = setTimeout(() => this.loadSuggestions(text.trim()), DEBOUNCE_MS);
  }

  protected onFocus(): void {
    if (!this.value().trim()) this.showRecent();
  }

  protected submit(event?: Event): void {
    event?.preventDefault();
    const option = this.options()[this.active()];
    if (this.open() && option) {
      this.choose(option);
      return;
    }
    this.emitSearch(this.value());
  }

  protected choose(option: Option): void {
    this.close();
    if (option.group === 'publication') {
      this.router.navigate(['/publications', option.value]);
    } else if (option.group === 'auteur') {
      this.router.navigate(['/chercheurs', option.value]);
    } else {
      this.value.set(option.value);
      this.emitSearch(option.value);
    }
  }

  protected clearRecent(): void {
    RecentSearches.clear();
    this.options.set([]);
    this.close();
    this.focus();
  }

  protected clear(): void {
    this.value.set('');
    this.focus();
    this.showRecent();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.options().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!count) return;
      event.preventDefault();
      this.open.set(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      // -1 = retour au champ de saisie, puis on boucle
      this.active.update(i => {
        const next = i + step;
        if (next < -1) return count - 1;
        return next >= count ? -1 : next;
      });
    } else if (event.key === 'Escape' && this.open()) {
      // Ferme les suggestions sans vider le champ (comportement natif des champs de recherche)
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    const t = event.target as HTMLElement | null;
    if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
    event.preventDefault();
    this.focus();
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  private emitSearch(q: string): void {
    this.close();
    RecentSearches.add(q);
    this.submitted.emit(q.trim());
  }

  private close(): void {
    this.open.set(false);
    this.active.set(-1);
  }

  private showRecent(): void {
    const recent = RecentSearches.list().map((q, i) => ({
      id: `sugg-recent-${i}`, group: 'recent' as const, label: q, value: q, segments: [{ text: q, hit: false }],
    }));
    this.options.set(recent);
    this.open.set(recent.length > 0);
  }

  private loadSuggestions(q: string): void {
    this.request?.unsubscribe();
    const terms = queryTerms(q);
    const authors: Option[] = (this.authors()?.matching(terms, 2) ?? []).map(r => ({
      id: `sugg-auteur-${r.slug}`, group: 'auteur', value: r.slug,
      label: `${r.prenom} ${r.nom}`, segments: highlight(`${r.prenom} ${r.nom}`, terms),
      meta: gradeLabel(r.grade), person: { prenom: r.prenom, nom: r.nom, photoUrl: r.photoUrl },
    }));
    this.request = this.service.suggest(q).subscribe(list => {
      const pubs = list.filter(s => s.kind === 'publication').slice(0, 4);
      const keywords = list.filter(s => s.kind === 'motcle');
      const room = MAX_SUGGESTIONS - pubs.length - authors.length;
      const options: Option[] = [
        ...pubs.map(s => ({
          id: `sugg-pub-${s.value}`, group: 'publication' as const, value: s.value, label: s.label,
          segments: highlight(s.label, terms),
        })),
        ...authors,
        ...keywords.slice(0, Math.max(0, room)).map((s, i) => ({
          id: `sugg-mot-${i}`, group: 'motcle' as const, value: s.value, label: s.label,
          segments: highlight(s.label, terms),
        })),
      ];
      this.options.set(options);
      this.active.set(-1);
      this.open.set(options.length > 0 && this.value().trim().length >= 2);
    });
  }
}
