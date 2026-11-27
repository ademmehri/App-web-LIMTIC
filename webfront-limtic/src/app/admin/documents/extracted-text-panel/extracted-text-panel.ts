import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { DocumentPage } from '../../../models/document.model';
import { Icon } from '../../../shared/icon/icon';

interface Segment { text: string; hit: boolean }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Texte extrait page par page : recherche surlignée, clic sur une page = affichage dans l'aperçu. */
@Component({
  selector: 'app-extracted-text-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './extracted-text-panel.html',
  styleUrl: './extracted-text-panel.css',
})
export class ExtractedTextPanel {
  /** `null` : chargement. */
  readonly pages = input<DocumentPage[] | null>(null);
  readonly error = input(false);
  readonly activePage = input(1);

  readonly pageSelect = output<number>();
  readonly termChange = output<string>();
  readonly retry = output<void>();

  protected readonly query = signal('');

  private readonly pattern = computed(() => {
    const q = this.query().trim();
    return q.length >= 2 ? new RegExp(escape(q), 'gi') : null;
  });

  protected readonly view = computed(() => {
    const re = this.pattern();
    return (this.pages() ?? []).map(p => {
      const text = p.contenu?.trim() ?? '';
      if (!re) return { page: p.numeroPage, hits: 0, segments: [{ text, hit: false }] as Segment[] };
      const segments: Segment[] = [];
      let last = 0;
      let hits = 0;
      for (const m of text.matchAll(re)) {
        const at = m.index ?? 0;
        if (at > last) segments.push({ text: text.slice(last, at), hit: false });
        segments.push({ text: m[0], hit: true });
        last = at + m[0].length;
        hits++;
      }
      if (last < text.length) segments.push({ text: text.slice(last), hit: false });
      return { page: p.numeroPage, hits, segments };
    });
  });
  protected readonly matches = computed(() => this.view().filter(v => v.hits > 0));
  protected readonly totalHits = computed(() => this.matches().reduce((n, v) => n + v.hits, 0));
  protected readonly shown = computed(() => (this.pattern() ? this.matches() : this.view()));

  protected search(value: string): void {
    this.query.set(value);
    const term = value.trim().length >= 2 ? value.trim() : '';
    this.termChange.emit(term);
    const first = this.matches()[0];
    if (term && first) this.pageSelect.emit(first.page);
  }
}
