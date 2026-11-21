import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { LabService } from '../../services/lab.service';
import { LabPresentation } from '../../models/lab.model';
import { RevealDirective } from '../../shared/reveal.directive';
import { AboutStatement } from '../about-statement/about-statement';
import { KeyFigures } from '../key-figures/key-figures';
import { AboutZigzagSection } from '../about-zigzag-section/about-zigzag-section';
import { LabFiguresService } from '../lab-figures.service';

/** Accueil, après la bande des partenaires : phrase de présentation, chiffres clés et mission. */
@Component({
  selector: 'app-home-about-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RevealDirective, AboutStatement, KeyFigures, AboutZigzagSection],
  template: `
    @if (p(); as lab) {
      @if (lab.introduction || mission()) {
        <section id="laboratoire" class="section" aria-label="Présentation du laboratoire">
          <div class="inner">
            @if (lab.introduction) {
              <app-about-statement [text]="lab.introduction" />
              <app-key-figures class="figures" [figures]="figures()" [keys]="keys" />
            }
            @if (mission(); as m) {
              <app-about-zigzag-section class="mission reveal--lg" appReveal [section]="m" headingId="home-mission-title"
                                        [link]="{ path: '/laboratoire', label: 'Découvrir le laboratoire' }" />
            }
          </div>
        </section>
      }
    }
  `,
  styles: `
    :host { display: block; }
    .section { padding: clamp(56px, 8vw, 104px) var(--page-gutter); background: var(--limtic-white); }
    .inner { max-width: var(--content-max); margin: 0 auto; }
    .figures { margin-top: clamp(40px, 5vw, 56px); }
    .mission { margin-top: clamp(64px, 9vw, 112px); }
  `,
})
export class HomeAboutSection {
  protected readonly keys = ['chercheurs', 'doctorants', 'publications', 'projets'];
  protected readonly p = toSignal(inject(LabService).presentation().pipe(map(x => x as LabPresentation | null)), { initialValue: null });
  protected readonly figures = toSignal(inject(LabFiguresService).figures(), { initialValue: null });
  protected readonly mission = computed(() => {
    const m = this.p()?.sections.mission;
    return m && m.titre.trim() && (m.texte.trim() || m.points.length) ? m : null;
  });
}
