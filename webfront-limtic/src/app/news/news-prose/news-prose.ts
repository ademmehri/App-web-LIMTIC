import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, inject, input } from '@angular/core';

/**
 * Contenu d'une actualité, déjà nettoyé par `sanitizeArticle`. Encapsulation désactivée : les styles
 * de lecture (préfixés `.news-prose`) doivent atteindre le HTML inséré par [innerHTML].
 */
@Component({
  selector: 'app-news-prose',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: '',
  styleUrl: './news-prose.css',
  host: { class: 'news-prose', '[innerHTML]': 'html()' },
})
export class NewsProse {
  readonly html = input.required<string>();
  /** Élément du contenu (sommaire, barre de lecture). */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
}
