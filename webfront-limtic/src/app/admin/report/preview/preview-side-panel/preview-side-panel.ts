import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/icon/icon';
import { CheckResult, SectionCode } from '../../../../models/report.model';
import { CheckRow } from '../../checks/check-row/check-row';
import { plural } from '../../report-format';

export interface PrepStep {
  key: string;
  label: string;
  detail: string;
  done: boolean;
  link: (string | number)[];
  linkLabel: string;
}

type Tab = 'preparation' | 'controles';

/**
 * Panneau droit de l'aperçu : options d'affichage, onglets « Préparation » (étapes avant la version finale) et
 * « Contrôles » (contrôles des rubriques de la page affichée). Commentaires internes : non gérés par le serveur.
 */
@Component({
  selector: 'app-preview-side-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, CheckRow],
  templateUrl: './preview-side-panel.html',
  styleUrl: './preview-side-panel.css',
})
export class PreviewSidePanel {
  readonly year = input.required<number>();
  readonly steps = input<PrepStep[] | null>(null);
  /** Contrôles en échec des rubriques de la page affichée. */
  readonly pageChecks = input<CheckResult[] | null>(null);
  readonly page = input(1);
  readonly pageSections = input<SectionCode[]>([]);
  readonly canCin = input(false);
  readonly draft = input(true);
  readonly withCin = model(false);
  readonly watermark = model(true);

  protected readonly tab = signal<Tab>('preparation');
  protected readonly doneCount = computed(() => (this.steps() ?? []).filter(s => s.done).length);
  protected readonly checksLabel = computed(() => {
    const n = this.pageChecks()?.length ?? 0;
    return n ? plural(n, 'contrôle à traiter', 'contrôles à traiter') : 'Aucun contrôle à traiter';
  });

  protected onTabKey(e: KeyboardEvent): void {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next: Tab = this.tab() === 'preparation' ? 'controles' : 'preparation';
    this.tab.set(next);
    document.getElementById(`ptab-${next}`)?.focus();
  }
}
