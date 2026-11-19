import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearcherPublication } from '../../models/researcher.model';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../researcher-avatar/researcher-avatar';
import { BrowserActions } from '../browser-actions';
import { toApa, toBibtex } from '../citation';
import { formatDate, publicationTypeLabel, rankingHelp, rankingTone } from '../researcher-labels';

const MAX_AUTHORS = 4;
const MAX_KEYWORDS = 4;

@Component({
  selector: 'app-publication-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar],
  templateUrl: './publication-card.html',
  styleUrls: ['./publication-card.css', './publication-card-actions.css', '../../shared/ranking-badge.css'],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'citeOpen.set(false)',
  },
})
export class PublicationCard {
  readonly publication = input.required<ResearcherPublication>();
  /** Chercheur dont on consulte la page : son nom est mis en évidence. */
  readonly currentSlug = input<string | null>(null);

  private readonly actions = inject(BrowserActions);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly allAuthors = signal(false);
  protected readonly allKeywords = signal(false);
  protected readonly citeOpen = signal(false);
  protected readonly copied = signal('');

  protected readonly typeLabel = computed(() => publicationTypeLabel(this.publication().type));
  protected readonly date = computed(() => formatDate(this.publication().date));
  protected readonly ranking = computed(() => {
    const r = this.publication().classement;
    if (!r) return null;
    return {
      label: r.systeme === 'CORE' ? `CORE ${r.niveau}` : r.niveau,
      tone: rankingTone(r),
      help: rankingHelp(r),
    };
  });

  protected readonly authors = computed(() => {
    const list = this.publication().auteurs;
    return this.allAuthors() ? list : list.slice(0, MAX_AUTHORS);
  });
  protected readonly hiddenAuthors = computed(() =>
    this.allAuthors() ? 0 : Math.max(0, this.publication().auteurs.length - MAX_AUTHORS));

  protected readonly keywords = computed(() => {
    const list = this.publication().motsCles;
    return this.allKeywords() ? list : list.slice(0, MAX_KEYWORDS);
  });
  protected readonly hiddenKeywords = computed(() =>
    this.allKeywords() ? 0 : Math.max(0, this.publication().motsCles.length - MAX_KEYWORDS));

  protected async copy(format: 'bibtex' | 'apa'): Promise<void> {
    const p = this.publication();
    const ok = await this.actions.copy(format === 'bibtex' ? toBibtex(p) : toApa(p));
    this.citeOpen.set(false);
    this.copied.set(ok
      ? `Référence ${format === 'bibtex' ? 'BibTeX' : 'APA'} copiée.`
      : 'La copie a échoué : votre navigateur bloque l’accès au presse-papiers.');
    setTimeout(() => this.copied.set(''), 3000);
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.citeOpen()) return;
    const menu = this.host.nativeElement.querySelector('.cite');
    if (menu && !menu.contains(event.target as Node)) this.citeOpen.set(false);
  }
}
