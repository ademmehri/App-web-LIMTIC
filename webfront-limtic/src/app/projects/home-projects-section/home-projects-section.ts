import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

import { IconName, Icon } from '../../shared/icon/icon';
import { RevealDirective } from '../../shared/reveal.directive';
import { ProjectService } from '../../services/project.service';
import { ProjectStats, ResearchProject } from '../../models/project.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { ProjectsCarousel } from '../projects-carousel/projects-carousel';

interface StatCard {
  key: keyof ProjectStats;
  icon: IconName;
  label: string;
  hint: string;
}

const CARDS: StatCard[] = [
  { key: 'enCours', icon: 'flask', label: 'Projets en cours', hint: 'Menés en ce moment par les équipes du laboratoire.' },
  { key: 'internationaux', icon: 'globe', label: 'Projets internationaux', hint: 'Programmes européens et coopérations bilatérales.' },
  { key: 'paysPartenaires', icon: 'flag', label: 'Pays partenaires', hint: 'Universités et instituts associés hors de Tunisie.' },
  { key: 'termines', icon: 'check', label: 'Projets terminés', hint: 'Résultats et livrables disponibles sur chaque fiche.' },
];

/** Accueil : introduction, chiffres issus de l'API et carrousel des projets (masquée sans projet). */
@Component({
  selector: 'app-home-projects-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, RevealDirective, ProjectsCarousel],
  templateUrl: './home-projects-section.html',
  styleUrls: ['./home-projects-section.css', './home-projects-stats.css'],
})
export class HomeProjectsSection {
  private readonly service = inject(ProjectService);
  protected readonly now = new Date();

  protected readonly state = toSignal(this.service.featured().pipe(toLoadable()), {
    initialValue: LOADING as Loadable<ResearchProject[]>,
  });
  private readonly stats = toSignal(this.service.stats().pipe(map(s => s as ProjectStats | null), catchError(() => of(null))), {
    initialValue: null,
  });

  protected readonly loading = computed(() => this.state().status === 'loading');
  protected readonly projects = computed(() => dataOr(this.state(), [] as ResearchProject[]));
  protected readonly visible = computed(() => this.loading() || this.projects().length > 0);
  /** Une donnée absente masque sa carte ; aucun chiffre par défaut. */
  protected readonly cards = computed(() => {
    const s = this.stats();
    return s ? CARDS.flatMap(c => (s[c.key] === null ? [] : [{ ...c, value: s[c.key] as number }])) : [];
  });
}
