import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { I18nService } from '../i18n/i18n.service';
import { HeroHighlight } from '../services/home-data.service';

/** Carte flottante « à la une » du hero : prochain événement ou dernière publication (squelette pendant le chargement). */
@Component({
  selector: 'app-hero-highlight-card',
  imports: [RouterLink],
  template: `
@let t = i18n.t().hero;
@if (loading()) {
  <div class="highlight highlight--loading" role="status">
    <span class="visually-hidden">{{ t.highlight.loading }}</span>
    <span class="limtic-skeleton hl-sk hl-sk--chip"></span>
    <span class="limtic-skeleton hl-sk hl-sk--line"></span>
    <span class="limtic-skeleton hl-sk hl-sk--line hl-sk--short"></span>
    <span class="limtic-skeleton hl-sk hl-sk--meta"></span>
  </div>
} @else if (highlight(); as hl) {
  <article class="highlight" aria-labelledby="highlight-title">
    <span class="highlight__bar" aria-hidden="true"></span>
    <p class="highlight__eyebrow">
      <span class="highlight__dot" aria-hidden="true"></span>
      {{ hl.kind === 'event' ? t.highlight.event : t.highlight.publication }}
    </p>
    <h2 id="highlight-title" class="highlight__title">{{ hl.title }}</h2>
    <p class="highlight__meta">
      @if (hl.date) {
        <time [attr.datetime]="hl.date">{{ formatDate(hl.date) }}</time>
      }
      @if (hl.author) {
        <span>{{ t.highlight.by }} {{ hl.author }}</span>
      }
    </p>
    <a [routerLink]="hl.link" class="highlight__link">
      {{ t.highlight.seeMore }}
      <span class="visually-hidden"> : {{ hl.title }}</span>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none"
           stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 12h14M13 6l6 6-6 6"/>
      </svg>
    </a>
  </article>
}
  `,
  styleUrl: './hero-highlight-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroHighlightCard {
  readonly loading = input(true);
  readonly highlight = input<HeroHighlight | null>(null);

  protected readonly i18n = inject(I18nService);

  protected formatDate(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat(this.i18n.locale(), { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  }
}
