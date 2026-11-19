import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { AxisService } from '../../services/axis.service';
import { AxisDetail } from '../../models/axis.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { AxisHero } from '../axis-hero/axis-hero';
import { AxisAmbition } from '../axis-ambition/axis-ambition';
import { AxisThemes } from '../axis-themes/axis-themes';
import { AxisMembers } from '../axis-members/axis-members';
import { AxisFeaturedPublications } from '../axis-featured-publications/axis-featured-publications';
import { AxisProjectsBento } from '../axis-projects-bento/axis-projects-bento';
import { AxisGallery } from '../axis-gallery/axis-gallery';
import { AxisNews } from '../axis-news/axis-news';
import { AxisJoin } from '../axis-join/axis-join';

/** Page d'un axe de recherche (/axes/:slug). */
@Component({
  selector: 'app-axis-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Navbar, FooterComponent, AxisHero, AxisAmbition, AxisThemes, AxisMembers, AxisFeaturedPublications,
    AxisProjectsBento, AxisGallery, AxisNews, AxisJoin,
  ],
  templateUrl: './axis-page.html',
  styleUrl: './axis-page.css',
})
export class AxisPage {
  private readonly service = inject(AxisService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  protected readonly slug = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map(p => p.get('slug') ?? ''), distinctUntilChanged()),
    { initialValue: '' },
  );
  private readonly slug$ = toObservable(this.slug);

  protected readonly state = toSignal(
    this.slug$.pipe(switchMap(s => this.service.get(s).pipe(tap(a => this.setSeo(a)), toLoadable()))),
    { initialValue: LOADING as Loadable<AxisDetail> },
  );
  protected readonly axis = computed(() => dataOr(this.state(), null as AxisDetail | null));
  protected readonly notFound = computed(() => {
    const s = this.state();
    return s.status === 'error' && s.notFound;
  });
  protected readonly leadSlugs = computed(() => this.axis()?.responsables.map(r => r.slug) ?? []);

  /** Sections secondaires : une erreur les masque sans bloquer la page. */
  protected readonly publications = this.optional(s => this.service.publications(s));
  protected readonly projects = this.optional(s => this.service.projects(s));
  protected readonly news = this.optional(s => this.service.news(s));
  protected readonly partners = this.optional(s => this.service.partners(s));

  private optional<T>(fetch: (slug: string) => Observable<T[]>) {
    return toSignal(
      this.slug$.pipe(switchMap(s => (s ? fetch(s).pipe(catchError(() => of([] as T[]))) : of([] as T[])))),
      { initialValue: [] as T[] },
    );
  }

  private setSeo(a: AxisDetail): void {
    this.title.setTitle(`${a.nom} — Axes de recherche du LIMTIC`);
    this.meta.updateTag({ name: 'description', content: a.description });
  }
}
