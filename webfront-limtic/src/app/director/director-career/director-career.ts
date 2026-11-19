import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerEntry, LabDirector } from '../../models/director.model';
import { ResearcherPublication, Supervision } from '../../models/researcher.model';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { PublicationCard } from '../../researchers/publication-card/publication-card';
import { SupervisionBoard } from '../../researchers/supervisions/supervision-board/supervision-board';
import { visibleSupervisions } from '../../researchers/supervisions/supervision-utils';
import { BrowserActions } from '../../researchers/browser-actions';
import { Loadable } from '../../researchers/loadable';
import { fullName, gradeLabel } from '../../researchers/researcher-labels';

export interface LabFigure {
  label: string;
  value: number | null;
}

type TabId = 'parcours' | 'publications' | 'encadrements';
const TABS: { id: TabId; label: string }[] = [
  { id: 'parcours', label: 'Parcours' },
  { id: 'publications', label: 'Publications récentes' },
  { id: 'encadrements', label: 'Encadrements' },
];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

@Component({
  selector: 'app-director-career',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar, PublicationCard, SupervisionBoard],
  templateUrl: './director-career.html',
  styleUrls: ['./director-career.css', './director-career-side.css'],
})
export class DirectorCareer {
  readonly director = input.required<LabDirector>();
  readonly publications = input.required<Loadable<ResearcherPublication[]>>();
  readonly supervisions = input.required<Loadable<Supervision[]>>();
  readonly figures = input.required<LabFigure[] | null>();

  private readonly actions = inject(BrowserActions);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabBtn');

  protected readonly tabs = TABS;
  protected readonly tab = signal<TabId>('parcours');
  protected readonly copied = signal(false);
  protected readonly today = new Date();

  protected readonly r = computed(() => this.director().chercheur);
  protected readonly name = computed(() => fullName(this.r()));
  protected readonly grade = computed(() => gradeLabel(this.r().grade));
  protected readonly recentPubs = computed(() => {
    const p = this.publications();
    return p.status === 'ok' ? [...p.data].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5) : [];
  });
  protected readonly supervisionList = computed(() => {
    const s = this.supervisions();
    return s.status === 'ok' ? visibleSupervisions(s.data) : [];
  });

  protected period(e: CareerEntry): string {
    const fmt = (d: string) => {
      const [y, m] = d.split('-').map(Number);
      return m ? `${MONTHS[m - 1]} ${y}` : String(y);
    };
    const start = new Date(e.dateDebut.length === 4 ? `${e.dateDebut}-01` : e.dateDebut);
    const end = e.dateFin ? new Date(e.dateFin.length === 4 ? `${e.dateFin}-12` : e.dateFin) : this.today;
    const years = Math.floor((end.getTime() - start.getTime()) / (365.25 * 24 * 3600 * 1000));
    const duration = years < 1 ? 'moins d’un an' : `${years} an${years > 1 ? 's' : ''}`;
    return `${fmt(e.dateDebut)} — ${e.dateFin ? fmt(e.dateFin) : 'aujourd’hui'} (${duration})`;
  }

  protected async copyEmail(email: string): Promise<void> {
    if (await this.actions.copy(email)) {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    }
  }

  protected onTabKeydown(event: KeyboardEvent, index: number): void {
    const map: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 };
    if (!(event.key in map)) return;
    event.preventDefault();
    const target = (map[event.key] + TABS.length) % TABS.length;
    this.tab.set(TABS[target].id);
    this.tabButtons()[target]?.nativeElement.focus();
  }
}
