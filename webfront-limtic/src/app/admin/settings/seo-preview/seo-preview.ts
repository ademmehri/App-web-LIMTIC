import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, input } from '@angular/core';

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Aperçu d'un résultat Google et d'une carte de partage (réseaux sociaux), mis à jour pendant la saisie. */
@Component({
  selector: 'app-seo-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="block">
      <figcaption class="cap">Résultat de recherche</figcaption>
      <div class="google">
        <p class="google__site">
          <span class="google__fav" aria-hidden="true">{{ siteName().slice(0, 1) }}</span>
          <span><span class="google__name">{{ siteName() }}</span><span class="google__url">{{ host() }}</span></span>
        </p>
        <p class="google__title">{{ shortTitle() || 'Titre du site' }}</p>
        <p class="google__desc">{{ shortDesc() || 'La description apparaît ici.' }}</p>
      </div>
    </figure>
    <figure class="block">
      <figcaption class="cap">Partage sur les réseaux</figcaption>
      <div class="share">
        <div class="share__img">
          @if (image()) { <img [src]="image()" alt="" /> } @else { <span>Image de partage 1200 × 630</span> }
        </div>
        <div class="share__text">
          <span class="share__host">{{ host() }}</span>
          <strong>{{ title() || 'Titre du site' }}</strong>
          <span class="share__desc">{{ description() }}</span>
        </div>
      </div>
    </figure>
  `,
  styleUrl: './seo-preview.css',
})
export class SeoPreview {
  private readonly doc = inject(DOCUMENT);

  readonly title = input('');
  readonly description = input('');
  readonly image = input<string | null>(null);
  readonly siteName = input('LIMTIC');

  protected readonly host = computed(() => this.doc.location?.host || 'limtic');
  /** Google tronque autour de 60 et 160 caractères. */
  protected readonly shortTitle = computed(() => cut(this.title(), 62));
  protected readonly shortDesc = computed(() => cut(this.description(), 160));
}
