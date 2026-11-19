import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

import { Supervision } from '../../../models/researcher.model';
import { Icon } from '../../../shared/icon/icon';
import { Loadable } from '../../loadable';
import { SupervisionBoard } from '../supervision-board/supervision-board';
import { SupervisionTimeline } from '../supervision-timeline/supervision-timeline';
import {
  RoleFilter, SupervisionFilters, SupervisionView, TypeFilter, applySupervisionFilters, parseSupervisionFilters,
  visibleSupervisions,
} from '../supervision-utils';

@Component({
  selector: 'app-supervisions-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, SupervisionBoard, SupervisionTimeline],
  templateUrl: './supervisions-tab.html',
  styleUrl: './supervisions-tab.css',
})
export class SupervisionsTab {
  readonly state = input.required<Loadable<Supervision[]>>();
  readonly retry = output<void>();

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Date de référence unique pour l'avancement et le repère « Aujourd'hui ». */
  protected readonly today = new Date();

  protected readonly views: { value: SupervisionView; label: string; icon: 'columns' | 'timeline' }[] = [
    { value: 'colonnes', label: 'Colonnes', icon: 'columns' },
    { value: 'frise', label: 'Frise', icon: 'timeline' },
  ];
  protected readonly types: { value: TypeFilter; label: string }[] = [
    { value: '', label: 'Tous' }, { value: 'these', label: 'Thèses' }, { value: 'mastere', label: 'Mastères' },
  ];
  protected readonly roles: { value: RoleFilter; label: string }[] = [
    { value: '', label: 'Tous' }, { value: 'directeur', label: 'Directeur' }, { value: 'co', label: 'Co-encadrant' },
  ];

  protected readonly filters = toSignal(this.route.queryParamMap.pipe(map(parseSupervisionFilters)), {
    initialValue: parseSupervisionFilters(this.route.snapshot.queryParamMap),
  });

  private readonly all = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? visibleSupervisions(s.data) : [];
  });
  protected readonly items = computed(() => applySupervisionFilters(this.all(), this.filters()));
  protected readonly years = computed(() =>
    [...new Set(this.all().map(s => s.anneePremiereInscription))].sort((a, b) => b - a));

  /** Résumé sur l'ensemble (hors filtres) : chiffres issus des données. */
  protected readonly summary = computed(() => {
    const all = this.all();
    return {
      total: all.length,
      ongoing: all.filter(s => s.statut === 'EN_COURS').length,
      done: all.filter(s => s.statut === 'SOUTENU').length,
    };
  });
  protected readonly filtered = computed(() => {
    const f = this.filters();
    return !!(f.type || f.role || f.annee);
  });

  protected set(change: Partial<SupervisionFilters>): void {
    const next = { ...this.filters(), ...change };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: {
        vue: next.vue === 'colonnes' ? null : next.vue,
        type: next.type || null,
        role: next.role || null,
        annee: next.annee ?? null,
      },
      // le changement de vue ne crée pas d'entrée d'historique
      replaceUrl: 'vue' in change,
      preserveFragment: true,
    });
  }

  protected reset(): void {
    this.set({ type: '', role: '', annee: null });
  }

  protected setYear(value: string): void {
    this.set({ annee: value ? Number(value) : null });
  }
}
