import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, filter, map, of, switchMap, tap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { RevealDirective } from '../../shared/reveal.directive';
import { LabDirector } from '../../models/director.model';
import { ResearcherPublication, Supervision } from '../../models/researcher.model';
import { DirectorService } from '../../services/director.service';
import { ResearcherService } from '../../services/researcher.service';
import { HomeDataService } from '../../services/home-data.service';
import { LOADING, Loadable, toLoadable } from '../../researchers/loadable';
import { DirectorHeader } from '../director-header/director-header';
import { DirectorMessage } from '../director-message/director-message';
import { DirectorQuote } from '../director-quote/director-quote';
import { DirectorCareer, LabFigure } from '../director-career/director-career';
import { plainText } from '../rich-text';

/** Page « Mot du directeur » : /laboratoire/directeur */
@Component({
  selector: 'app-director-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, FooterComponent, RevealDirective, DirectorHeader, DirectorMessage, DirectorQuote, DirectorCareer],
  templateUrl: './director-page.html',
  styleUrl: './director-page.css',
})
export class DirectorPage {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly researchers = inject(ResearcherService);
  private readonly home = inject(HomeDataService);
  private readonly service = inject(DirectorService);

  private readonly reload = signal(0);
  protected readonly state = toSignal(
    toObservable(this.reload).pipe(
      switchMap(() => this.service.get().pipe(tap(d => this.setSeo(d)), toLoadable())),
    ),
    { initialValue: LOADING as Loadable<LabDirector> },
  );
  protected readonly director = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? s.data : null;
  });

  private readonly slug$ = toObservable(computed(() => this.director()?.chercheur.slug ?? null)).pipe(
    filter((s): s is string => !!s),
  );
  protected readonly publications = toSignal(
    this.slug$.pipe(switchMap(slug => this.researchers.publications(slug).pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<ResearcherPublication[]> },
  );
  protected readonly supervisions = toSignal(
    this.slug$.pipe(switchMap(slug => this.researchers.supervisions(slug).pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<Supervision[]> },
  );

  /** Chiffres du laboratoire issus de l'API ; `null` = non communiqué (jamais inventé). */
  protected readonly figures = toSignal(
    combineLatest([
      this.home.keyFigures(this.home.publications()),
      this.researchers.list().pipe(
        map(list => list.filter(r => r.statut === 'ACTIF').length as number | null),
        catchError(() => of(null)),
      ),
    ]).pipe(
      map(([k, chercheurs]): LabFigure[] => [
        { label: 'Chercheurs', value: chercheurs ?? k.chercheurs },
        { label: 'Doctorants', value: k.doctorants },
        { label: 'Publications', value: k.publications },
        { label: 'Projets', value: k.projets },
      ]),
      catchError(() => of(null)),
    ),
    { initialValue: null as LabFigure[] | null },
  );

  constructor() {
    this.title.setTitle('Mot du directeur — LIMTIC');
  }

  protected retry(): void {
    this.reload.update(n => n + 1);
  }

  private setSeo(d: LabDirector): void {
    const name = `${d.chercheur.prenom} ${d.chercheur.nom}`;
    this.title.setTitle('Mot du directeur — LIMTIC');
    const text = plainText(d.motHtml);
    this.meta.updateTag({
      name: 'description',
      content: text
        ? `${name}, ${d.fonction.toLowerCase()} LIMTIC : ${text}`.slice(0, 155).replace(/\s+\S*$/, '') + '…'
        : `${name}, ${d.fonction.toLowerCase()} LIMTIC : mot du directeur, parcours et responsabilités.`,
    });
  }
}
