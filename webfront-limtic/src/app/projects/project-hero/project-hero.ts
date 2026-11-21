import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearchProject } from '../../models/project.model';
import { Icon } from '../../shared/icon/icon';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { BrowserActions } from '../../researchers/browser-actions';
import { ProjectStatusPill } from '../project-status/project-status';
import { TYPE_LABEL, dateRange, statusOf } from '../project-utils';

/** En-tête d'un projet : fil d'Ariane, grande image (voile vert sombre), pastilles et actions. */
@Component({
  selector: 'app-project-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, AxisImage, ProjectStatusPill],
  template: `
    @let p = project();
    <nav class="crumbs" aria-label="Fil d’Ariane">
      <span>Recherche</span>
      <span aria-hidden="true">/</span>
      <a routerLink="/projets">Projets</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{{ p.acronyme ?? p.titre }}</span>
    </nav>

    <div class="hero">
      <app-axis-image class="hero__image" [src]="p.imageUrl" alt="" tone="dark" [priority]="true" sizes="100vw" />
      <div class="hero__body">
        @if (p.acronyme) { <p class="hero__acronym">{{ p.acronyme }}</p> }
        <h1 class="hero__title">{{ p.titre }}</h1>
        <p class="hero__pills">
          @if (p.type) { <span class="pill">{{ typeLabel[p.type] }}</span> }
          <app-project-status [status]="status()" tone="glass" />
        </p>
        <p class="hero__when">
          @if (p.programme) { <span>{{ p.programme }}</span><span class="hero__sep" aria-hidden="true">·</span> }
          <app-icon name="calendar" [size]="18" /> <span>{{ dates() }}</span>
        </p>
      </div>
    </div>

    <div class="actions">
      @if (p.projectUrl) {
        <a class="btn btn--primary" [href]="p.projectUrl" target="_blank" rel="noopener">
          Site du projet <app-icon name="external" [size]="16" /><span class="visually-hidden">(nouvel onglet)</span>
        </a>
      }
      <button type="button" class="btn" (click)="share()">
        <app-icon [name]="copied() ? 'check' : 'share'" [size]="16" /> {{ copied() ? 'Lien copié' : 'Partager' }}
      </button>
      <span class="visually-hidden" role="status">{{ copied() ? 'Lien de la page copié.' : '' }}</span>
    </div>
  `,
  styleUrl: './project-hero.css',
})
export class ProjectHero {
  readonly project = input.required<ResearchProject>();
  readonly now = input.required<Date>();

  private readonly actions = inject(BrowserActions);
  private readonly doc = inject(DOCUMENT);

  protected readonly typeLabel = TYPE_LABEL;
  protected readonly copied = signal(false);
  protected readonly status = computed(() => statusOf(this.project(), this.now()));
  protected readonly dates = computed(() => dateRange(this.project()));

  protected async share(): Promise<void> {
    if (await this.actions.copy(this.doc.location?.href ?? '')) {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    }
  }
}
