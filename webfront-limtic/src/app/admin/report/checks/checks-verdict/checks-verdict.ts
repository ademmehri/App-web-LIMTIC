import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { plural } from '../../report-format';

export interface CheckTotals {
  bloquants: number;
  avertissements: number;
  reussis: number;
  ignores: number;
  total: number;
}

/**
 * Verdict des contrôles (annoncé aux lecteurs d'écran) et trois tuiles : bloquants, avertissements,
 * contrôles réussis. Le bouton « Générer la version finale » n'apparaît que si rien ne bloque et que la
 * campagne le permet.
 */
@Component({
  selector: 'app-checks-verdict',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './checks-verdict.html',
  styleUrl: './checks-verdict.css',
})
export class ChecksVerdict {
  /** `null` : chargement. */
  readonly totals = input<CheckTotals | null>(null);
  /** La campagne autorise la version finale (en revue ou clôturée). */
  readonly finalAllowed = input(false);
  readonly busy = input(false);

  readonly generate = output<void>();
  readonly pick = output<'bloquants' | 'avertissements' | 'reussis'>();

  protected readonly verdict = computed(() => {
    const t = this.totals();
    if (!t) return null;
    if (t.bloquants) return {
      tone: 'danger', icon: 'ban' as const,
      title: `${plural(t.bloquants, 'erreur bloquante', 'erreurs bloquantes')} : la version finale ne peut pas être générée`,
      text: 'Corrigez chaque erreur depuis la liste ci-dessous, puis relancez les contrôles.',
    };
    if (t.avertissements) return {
      tone: 'warn', icon: 'alert' as const,
      title: `Aucune erreur bloquante, ${plural(t.avertissements, 'avertissement', 'avertissements')} à vérifier`,
      text: 'Les avertissements n’empêchent pas la génération : vérifiez-les, corrigez-les ou ignorez-les avec un motif.',
    };
    return {
      tone: 'ok', icon: 'check' as const, title: 'Tout est prêt pour la version finale',
      text: this.finalAllowed() ? 'Aucune erreur bloquante ni avertissement en attente.' : 'La version finale pourra être générée dès que la campagne passera en revue.',
    };
  });

  protected readonly tiles = computed(() => {
    const t = this.totals();
    return [
      { key: 'bloquants' as const, label: 'Bloquants', value: t ? String(t.bloquants) : null, hint: 'Empêchent la version finale', tone: t?.bloquants ? 'danger' : 'neutral', icon: 'ban' as const },
      { key: 'avertissements' as const, label: 'Avertissements', value: t ? String(t.avertissements) : null, hint: t?.ignores ? `${plural(t.ignores, 'ignoré', 'ignorés')} avec motif` : 'À vérifier, sans blocage', tone: t?.avertissements ? 'warn' : 'neutral', icon: 'alert' as const },
      { key: 'reussis' as const, label: 'Contrôles réussis', value: t ? `${t.reussis} / ${t.total}` : null, hint: 'Règle par rubrique', tone: 'ok', icon: 'check' as const },
    ];
  });
}
