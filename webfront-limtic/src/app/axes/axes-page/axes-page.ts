import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { Icon } from '../../shared/icon/icon';
import { AxisService } from '../../services/axis.service';
import { AxesOverview } from '../../models/axis.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { AxesIntro } from '../axes-intro/axes-intro';
import { AxisGrid } from '../axis-grid/axis-grid';
import { AxisZigzagSection } from '../axis-zigzag-section/axis-zigzag-section';
import { JoinBanner } from '../join-banner/join-banner';

/** Une section sombre sur trois au plus, pour rythmer sans alourdir. */
const DARK_EVERY = 3;

/** Liste des axes de recherche (/axes). */
@Component({
  selector: 'app-axes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter, Icon, AxesIntro, AxisGrid, AxisZigzagSection, JoinBanner],
  templateUrl: './axes-page.html',
  styleUrl: './axes-page.css',
})
export class AxesPage {
  protected readonly state = toSignal(inject(AxisService).list().pipe(toLoadable()), {
    initialValue: LOADING as Loadable<AxesOverview>,
  });
  protected readonly data = computed(() => dataOr(this.state(), null as AxesOverview | null));
  protected readonly axes = computed(() => this.data()?.axes ?? []);

  protected isDark(i: number): boolean {
    return i % DARK_EVERY === 1;
  }

  constructor() {
    inject(Title).setTitle('Axes de recherche — LIMTIC');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Les axes de recherche du LIMTIC (ISI, Université de Tunis El Manar) : thèmes, responsables, '
        + 'membres, publications et projets.',
    });
  }
}
