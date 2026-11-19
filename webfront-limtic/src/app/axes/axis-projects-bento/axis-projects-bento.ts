import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AxisProject } from '../../models/axis.model';
import { formatDate } from '../../researchers/researcher-labels';
import { AxisImage } from '../axis-image/axis-image';

const MAX_TILES = 4;

/** Mosaïque des projets : une carte haute, deux larges, une haute (adaptée au nombre de projets). */
@Component({
  selector: 'app-axis-projects-bento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AxisImage],
  template: `
    <div class="inner">
      <div class="head">
        <h2 class="head__title" id="projects-title">Projets</h2>
        @if (projects().length > tiles().length) {
          <a class="head__link" routerLink="/projects">Tous les projets ({{ projects().length }})</a>
        }
      </div>
      <ul class="bento" [class]="'bento--' + tiles().length">
        @for (p of tiles(); track p.id; let i = $index) {
          <li class="tile" [class]="'tile--' + (i + 1)">
            <a class="tile__link" routerLink="/projects" [queryParams]="{ projet: p.id }">
              <app-axis-image class="tile__image" [src]="p.imageUrl" alt="" tone="dark" [label]="p.acronyme"
                              sizes="(max-width: 767px) 100vw, 50vw" />
              <span class="tile__body">
                @if (p.acronyme) { <span class="tile__acronym">{{ p.acronyme }}</span> }
                <span class="tile__title">{{ p.titre }}</span>
                <span class="tile__meta">
                  <span class="tile__status" [class.tile__status--done]="p.statut === 'TERMINE'">
                    {{ p.statut === 'TERMINE' ? 'Terminé' : 'En cours' }}
                  </span>
                  <span>{{ period(p) }}</span>
                </span>
              </span>
            </a>
          </li>
        }
      </ul>
    </div>
  `,
  styleUrl: './axis-projects-bento.css',
  host: { role: 'region', 'aria-labelledby': 'projects-title' },
})
export class AxisProjectsBento {
  readonly projects = input.required<AxisProject[]>();
  protected readonly tiles = computed(() => this.projects().slice(0, MAX_TILES));

  /** « mars 2021 – févr. 2024 », « depuis janv. 2023 » */
  protected period(p: AxisProject): string {
    const start = formatDate(p.dateDebut.slice(0, 7));
    return p.dateFin ? `${start} – ${formatDate(p.dateFin.slice(0, 7))}` : `Depuis ${start}`;
  }
}
