import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ReportCampaign } from '../../../models/report.model';
import { dateBlock, plural } from '../report-format';

/** Échéances de la campagne : bloc date, libellé, jours restants (ou « passée »). */
@Component({
  selector: 'app-deadlines-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="bo-card" aria-labelledby="deadlines-title">
      <header class="bo-card__head">
        <div>
          <h2 class="bo-card__title" id="deadlines-title"><app-icon name="calendar" [size]="18" />Échéances</h2>
          <p class="bo-card__sub">Jalons de la campagne {{ campaign()?.annee }}.</p>
        </div>
      </header>
      <div class="bo-card__body">
        @if (!items().length) {
          <div class="bo-empty"><span class="bo-empty__icon"><app-icon name="calendar" [size]="22" /></span><p>Aucune date fixée pour cette campagne.</p></div>
        } @else {
          <ul class="list">
            @for (d of items(); track d.label) {
              <li class="item" [class.is-past]="d.past">
                <span class="date" aria-hidden="true"><strong>{{ d.block.day }}</strong>{{ d.block.month }}</span>
                <span class="text">
                  <span class="label">{{ d.label }}</span>
                  <span class="when" [class.is-soon]="d.soon">{{ d.when }}</span>
                </span>
              </li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styleUrl: './deadlines-card.css',
})
export class DeadlinesCard {
  readonly campaign = input<ReportCampaign | null>(null);

  protected readonly items = computed(() => {
    const c = this.campaign();
    if (!c) return [];
    const today = new Date();
    const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const raw: [string, string | null][] = [
      ['Ouverture de la saisie', c.ouverture],
      [`Arrêté du budget au ${c.arreteBudget ? new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit' }).format(new Date(`${c.arreteBudget}T12:00:00`)) : ''}`, c.arreteBudget],
      ['Fin de la saisie', c.finSaisie],
      ['Clôture de la campagne', c.cloture],
    ];
    return raw.filter((r): r is [string, string] => !!r[1]).map(([label, iso]) => {
      const [y, m, d] = iso.split('-').map(Number);
      const days = Math.round((Date.UTC(y, m - 1, d) - t0) / 86_400_000);
      return {
        label, iso, block: dateBlock(iso), past: days < 0, soon: days >= 0 && days <= 7,
        when: days > 1 ? `Dans ${plural(days, 'jour', 'jours')}` : days === 1 ? 'Demain' : days === 0 ? 'Aujourd’hui' : 'Passée',
      };
    }).sort((a, b) => a.iso.localeCompare(b.iso));
  });
}
