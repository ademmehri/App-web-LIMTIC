import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/icon/icon';
import { CheckResult } from '../../../../models/report.model';
import { CHECK_RULE, CheckCode } from '../../../../report/report-checks.config';
import { correctionTarget } from '../../../../report/report-output';
import { dateTime, plural } from '../../report-format';

let seq = 0;

/**
 * Un contrôle dans une rubrique : état, message (problème et correction), nombre d'éléments, « Corriger »
 * et liste dépliable des éléments concernés. Un avertissement peut être ignoré (motif) ou rétabli.
 */
@Component({
  selector: 'app-check-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './check-row.html',
  styleUrl: './check-row.css',
})
export class CheckRow {
  protected readonly uid = `chk-${++seq}`;

  readonly result = input.required<CheckResult>();
  readonly year = input.required<number>();
  readonly canIgnore = input(false);
  /** Affichage compact (panneau de l'aperçu) : pas de liste dépliable. */
  readonly compact = input(false);

  readonly ignore = output<CheckResult>();
  readonly restore = output<CheckResult>();

  protected readonly open = signal(false);
  protected readonly rule = computed(() => CHECK_RULE.get(this.result().code as CheckCode)!);
  protected readonly target = computed(() => correctionTarget(this.result(), this.year()));
  protected readonly failed = computed(() => this.result().etat !== 'REUSSI');
  protected readonly count = computed(() => plural(this.result().elements.length, 'élément', 'éléments'));
  protected readonly icon = computed(() => {
    const r = this.result();
    if (r.etat === 'REUSSI') return { name: 'check' as const, tone: 'ok', label: 'Réussi' };
    if (r.etat === 'IGNORE') return { name: 'eyeOff' as const, tone: 'muted', label: 'Ignoré' };
    return r.niveau === 'BLOQUANT' ? { name: 'close' as const, tone: 'danger', label: 'Bloquant' } : { name: 'alert' as const, tone: 'warn', label: 'Avertissement' };
  });
  protected readonly preview = computed(() => this.result().elements.slice(0, 50));
  protected readonly dateTime = dateTime;
}
