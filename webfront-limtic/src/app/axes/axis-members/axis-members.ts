import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal, viewChildren } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, combineLatest, switchMap } from 'rxjs';

import { AxisService, MemberType } from '../../services/axis.service';
import { AxisCounts } from '../../models/axis.model';
import { ResearcherSummary } from '../../models/researcher.model';
import { Student } from '../../models/student.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { ResearcherCard } from '../../researchers/researcher-card/researcher-card';
import { StudentCard } from '../../students/student-card/student-card';
import { toRow } from '../../students/student-labels';
import { collator } from '../../researchers/researcher-labels';

const TABS: { id: MemberType; label: string; key: keyof AxisCounts }[] = [
  { id: 'chercheurs', label: 'Chercheurs', key: 'chercheurs' },
  { id: 'doctorants', label: 'Doctorants', key: 'doctorants' },
  { id: 'masteriens', label: 'Mastériens', key: 'masteriens' },
];

/** Membres de l'axe par catégorie ; responsables en premier. */
@Component({
  selector: 'app-axis-members',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResearcherCard, StudentCard],
  templateUrl: './axis-members.html',
  styleUrl: './axis-members.css',
  host: { role: 'region', 'aria-labelledby': 'members-title' },
})
export class AxisMembers {
  readonly slug = input.required<string>();
  readonly counts = input.required<AxisCounts>();
  readonly leads = input<string[]>([]);

  private readonly service = inject(AxisService);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');

  protected readonly active = signal<MemberType>('chercheurs');
  protected readonly tabs = computed(() =>
    TABS.map(t => ({ ...t, count: this.counts()[t.key] })).filter(t => (t.count ?? 0) > 0 || t.id === 'chercheurs'));
  protected readonly skeletons = [0, 1, 2];

  protected readonly state = toSignal(
    combineLatest([toObservable(this.slug), toObservable(this.active)]).pipe(
      switchMap(([slug, type]) => this.fetch(slug, type).pipe(toLoadable())),
    ),
    { initialValue: LOADING as Loadable<(ResearcherSummary | Student)[]> },
  );

  protected readonly researchers = computed(() => {
    if (this.active() !== 'chercheurs') return [];
    const leads = this.leads();
    return (dataOr(this.state(), []) as ResearcherSummary[]).slice().sort((a, b) =>
      Number(leads.includes(b.slug)) - Number(leads.includes(a.slug)) || collator.compare(a.nom, b.nom));
  });
  protected readonly students = computed(() =>
    this.active() === 'chercheurs' ? [] : (dataOr(this.state(), []) as Student[]).map(toRow));

  private fetch(slug: string, type: MemberType): Observable<(ResearcherSummary | Student)[]> {
    return type === 'chercheurs' ? this.service.members(slug, type) : this.service.members(slug, type);
  }

  protected onKeydown(event: KeyboardEvent, i: number): void {
    const tabs = this.tabs();
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = (next + tabs.length) % tabs.length;
    this.active.set(tabs[target].id);
    this.tabButtons()[target]?.nativeElement.focus();
  }
}
