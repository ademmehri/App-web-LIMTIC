import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { Icon } from '../../shared/icon/icon';
import { RevealDirective } from '../../shared/reveal.directive';
import { HERO_SLIDES } from '../../data/hero-slides';
import { TUTELLES } from '../../data/partners';
import { LabPresentation, LabSection } from '../../models/lab.model';
import { AxisSummary } from '../../models/axis.model';
import { LabDirector } from '../../models/director.model';
import { ResearcherSummary } from '../../models/researcher.model';
import { LabService } from '../../services/lab.service';
import { AxisService } from '../../services/axis.service';
import { DirectorService } from '../../services/director.service';
import { ResearcherService } from '../../services/researcher.service';
import { SiteSettingsService } from '../../services/site-settings.service';
import { AboutStatement } from '../about-statement/about-statement';
import { KeyFigures } from '../key-figures/key-figures';
import { AboutZigzagSection } from '../about-zigzag-section/about-zigzag-section';
import { HistoryTimeline } from '../history-timeline/history-timeline';
import { HowWeWork } from '../how-we-work/how-we-work';
import { LeadershipTeam } from '../leadership-team/leadership-team';
import { Testimonials } from '../testimonials/testimonials';
import { LabFiguresService } from '../lab-figures.service';

const BANNER = HERO_SLIDES[3]?.src ?? HERO_SLIDES[0].src;
const filled = (s: LabSection | undefined): LabSection | null => (s && s.titre.trim() && (s.texte.trim() || s.points.some(p => p.trim())) ? s : null);

/** Page « Le laboratoire » (/laboratoire) : présentation générale, organisation et équipe de direction. */
@Component({
  selector: 'app-lab-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Navbar, SiteFooter, Icon, RevealDirective, AboutStatement, KeyFigures, AboutZigzagSection, HistoryTimeline, HowWeWork,
    LeadershipTeam, Testimonials,
  ],
  templateUrl: './lab-page.html',
  styleUrls: ['./lab-page.css', './lab-page-org.css'],
})
export class LabPage {
  protected readonly site = inject(SiteSettingsService);
  protected readonly banner = { src: `${BANNER}-1280.webp`, srcset: `${BANNER}-1280.webp 1280w, ${BANNER}-1920.webp 1920w` };
  protected readonly tutelles = TUTELLES;
  protected readonly attachment = computed(() => {
    const i = this.site.identity();
    return [i.etablissement, i.universite].filter(x => x?.trim()).join(', ');
  });

  protected readonly p = toSignal(inject(LabService).presentation().pipe(map(x => x as LabPresentation | null)), { initialValue: null });
  protected readonly figures = toSignal(inject(LabFiguresService).figures(), { initialValue: null });
  protected readonly director = toSignal(inject(DirectorService).get().pipe(map(d => d as LabDirector | null), catchError(() => of(null))), { initialValue: null });
  protected readonly axes = toSignal(inject(AxisService).list().pipe(map(o => o.axes), catchError(() => of([] as AxisSummary[]))), { initialValue: [] as AxisSummary[] });
  protected readonly researchers = toSignal(inject(ResearcherService).list().pipe(catchError(() => of([] as ResearcherSummary[]))), { initialValue: [] as ResearcherSummary[] });

  protected readonly mission = computed(() => filled(this.p()?.sections.mission));
  protected readonly vision = computed(() => filled(this.p()?.sections.vision));
  protected readonly history = computed(() => {
    const s = this.p()?.sections.histoire;
    return filled(s) ?? (s?.titre.trim() && this.p()!.dates.length ? s : null);
  });
  protected readonly hasWork = computed(() => {
    const p = this.p();
    return !!p && (!!p.video || !!p.photoFonctionnement || p.fonctionnement.some(i => i.titre.trim()));
  });
  protected readonly hasLeaders = computed(() => !!this.director() || this.axes().some(a => a.responsables.length));

  constructor() {
    inject(Title).setTitle('Le laboratoire — LIMTIC');
    const i = this.site.identity();
    inject(Meta).updateTag({
      name: 'description',
      content: `${i.nom} (${i.acronyme}), ${i.etablissement}, ${i.universite} : mission, organisation, équipe de direction et chiffres clés.`
        .slice(0, 158),
    });
  }
}
