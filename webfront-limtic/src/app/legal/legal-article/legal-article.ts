import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, inject, input } from '@angular/core';

import { DataTableLegal, LegalTableRow } from '../data-table-legal/data-table-legal';

/**
 * Texte d'une page légale en sections numérotées (compteur CSS sur les h2), avec le tableau des
 * données inséré à la place du marqueur [[donnees]]. Encapsulation désactivée : les styles
 * (préfixés `.legal-article`) doivent atteindre le HTML inséré par [innerHTML].
 */
@Component({
  selector: 'app-legal-article',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [DataTableLegal],
  host: { class: 'legal-article' },
  template: `
    <div class="legal-article__part" [innerHTML]="before()"></div>
    @if (after() !== null) {
      <app-data-table-legal [rows]="rows()" />
      <div class="legal-article__part" [innerHTML]="after()"></div>
    }
  `,
  styleUrl: './legal-article.css',
})
export class LegalArticle {
  readonly before = input.required<string>();
  readonly after = input<string | null>(null);
  readonly rows = input<LegalTableRow[]>([]);
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
}
