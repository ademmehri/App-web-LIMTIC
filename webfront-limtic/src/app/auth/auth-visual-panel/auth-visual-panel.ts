import { ChangeDetectionStrategy, Component, DestroyRef, PLATFORM_ID, afterNextRender, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import { HERO_SLIDES } from '../../data/hero-slides';
import { AxisService } from '../../services/axis.service';
import { SiteSettingsService } from '../../services/site-settings.service';

interface PanelStory {
  key: string;
  kicker: string;
  title: string;
  text: string;
}

const DELAY = 7000;
const NUM = new Intl.NumberFormat('fr-FR');

/**
 * Panneau visuel : photographies du hero de l'accueil en fondu lent et carte translucide au contenu
 * institutionnel (identité du laboratoire, chiffres et axes lus dans l'API). Aucun témoignage ni citation.
 * Pause au survol et au focus ; sans défilement automatique si `prefers-reduced-motion`.
 */
@Component({
  selector: 'app-auth-visual-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auth-visual-panel.html',
  styleUrl: './auth-visual-panel.css',
  host: { '(mouseenter)': 'hold.set(true)', '(mouseleave)': 'hold.set(false)', '(focusin)': 'hold.set(true)', '(focusout)': 'hold.set(false)' },
})
export class AuthVisualPanel {
  private readonly site = inject(SiteSettingsService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private timer: ReturnType<typeof setInterval> | null = null;

  protected readonly slides = HERO_SLIDES;
  protected readonly index = signal(0);
  protected readonly hold = signal(false);
  protected readonly reduced = signal(false);
  private readonly axes = toSignal(inject(AxisService).list().pipe(catchError(() => of(null))), { initialValue: null });

  /** Contenus de la carte : seuls ceux dont les données existent sont proposés. */
  protected readonly stories = computed<PanelStory[]>(() => {
    const id = this.site.identity();
    const a = this.axes();
    const place = [id.etablissement, id.universite].filter(Boolean).join(', ');
    const list: PanelStory[] = [{ key: 'identite', kicker: id.acronyme, title: id.nom, text: place ? `Laboratoire rattaché à ${place}.` : '' }];
    if (a?.totaux.doctorants) {
      list.push({ key: 'doctorants', kicker: 'Formation par la recherche', title: `${NUM.format(a.totaux.doctorants)} doctorants`, text: `préparent leur thèse au ${id.acronyme}.` });
    }
    if (a?.totaux.chercheurs && a.axes.length) {
      list.push({
        key: 'chercheurs', kicker: 'Recherche', title: `${NUM.format(a.totaux.chercheurs)} enseignants-chercheurs`,
        text: `répartis sur ${a.axes.length} axe${a.axes.length > 1 ? 's' : ''} de recherche.`,
      });
    }
    for (const axis of a?.axes ?? []) {
      if (axis.description) list.push({ key: `axe-${axis.slug}`, kicker: 'Axe de recherche', title: axis.nom, text: axis.description });
    }
    return list;
  });
  protected readonly count = computed(() => Math.max(this.slides.length, this.stories().length));
  protected readonly dots = computed(() => Array.from({ length: this.count() }, (_, i) => i));
  /** Changement demandé par l'utilisateur : annoncé ; le défilement automatique ne l'est pas. */
  protected readonly manual = signal(false);
  protected readonly image = computed(() => this.index() % this.slides.length);
  protected readonly story = computed(() => this.stories()[this.index() % this.stories().length]);

  constructor() {
    afterNextRender(() => {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reduced.set(media.matches);
      media.addEventListener('change', e => { this.reduced.set(e.matches); this.restart(); });
      this.restart();
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected go(step: number): void {
    this.manual.set(true);
    this.index.update(i => (i + step + this.count()) % this.count());
    this.restart();
  }

  private restart(): void {
    this.stop();
    if (!this.browser || this.reduced()) return;
    this.timer = setInterval(() => { if (!this.hold() && !document.hidden) this.index.update(i => (i + 1) % this.count()); }, DELAY);
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
