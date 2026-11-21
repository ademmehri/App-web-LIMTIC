import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { LabTestimonial } from '../../models/lab.model';
import { initials } from '../../researchers/researcher-labels';

/**
 * « Ils parlent du LIMTIC » : uniquement des témoignages réels, publiés avec l'accord de la personne.
 * Ni étoiles ni notes. Rangée horizontale à accroche, défilement natif (clavier, doigt).
 */
@Component({
  selector: 'app-testimonials',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="head">
      <h2 class="head__title" id="testimonials-title">Ils parlent du LIMTIC</h2>
      <p class="head__text">Doctorants, diplômés et partenaires racontent leur expérience au laboratoire.</p>
    </header>
    <ul class="row" tabindex="0" aria-labelledby="testimonials-title">
      @for (t of shown(); track t.id) {
        <li class="card">
          <figure class="quote">
            <blockquote class="quote__text"><p>{{ t.citation }}</p></blockquote>
            <figcaption class="who">
              @if (t.photoUrl) { <img class="who__photo" [src]="t.photoUrl" alt="" width="48" height="48" loading="lazy" /> }
              @else { <span class="who__photo who__photo--initials" aria-hidden="true">{{ letters(t.nom) }}</span> }
              <span class="who__text"><strong>{{ t.nom }}</strong><span>{{ t.fonction }}</span></span>
            </figcaption>
          </figure>
        </li>
      }
    </ul>
  `,
  styleUrl: './testimonials.css',
})
export class Testimonials {
  readonly items = input.required<LabTestimonial[]>();
  protected readonly shown = computed(() => this.items().filter(t => t.accord && t.citation.trim() && t.nom.trim()));

  protected letters(nom: string): string {
    const [a = '', ...rest] = nom.trim().split(/\s+/);
    return initials(a, rest.pop() ?? '');
  }
}
