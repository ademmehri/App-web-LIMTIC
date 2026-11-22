import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { ReportVersion } from '../../../models/report.model';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { dateTime } from '../report-format';

const ETAT = { PRETE: ['Prête', 'success'], EN_COURS: ['En cours', 'info'], ECHEC: ['Échec', 'danger'] } as const;
const FORMAT = { DOCX: 'Word', PDF: 'PDF', XLSX: 'Excel' } as const;

/** « Dernières versions » : les trois dernières versions générées et leur état. */
@Component({
  selector: 'app-recent-versions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, StatusPill],
  template: `
    <section class="bo-card" aria-labelledby="versions-title">
      <header class="bo-card__head head">
        <div>
          <h2 class="bo-card__title" id="versions-title"><app-icon name="history" [size]="18" />Dernières versions</h2>
          <p class="bo-card__sub">Documents générés pour la campagne {{ year() }}.</p>
        </div>
        <a class="more" [routerLink]="['/admin/rapport', year(), 'rapports']">Tous les rapports <app-icon name="arrow" [size]="14" /></a>
      </header>
      <div class="bo-card__body">
        @if (error()) {
          <div class="bo-empty"><span class="bo-empty__icon"><app-icon name="history" [size]="22" /></span><p>Les versions ne sont pas disponibles pour le moment.</p></div>
        } @else if (versions() === null) {
          <span class="bo-skeleton sk" aria-hidden="true"></span>
        } @else if (!rows().length) {
          <div class="bo-empty"><span class="bo-empty__icon"><app-icon name="history" [size]="22" /></span><p>Aucune version générée pour cette campagne.</p></div>
        } @else {
          <div class="bo-table-wrap">
            <table class="bo-table">
              <caption class="visually-hidden">Dernières versions générées</caption>
              <thead>
                <tr><th scope="col">Nom</th><th scope="col">Nature</th><th scope="col">Formats</th><th scope="col">Date</th><th scope="col">Auteur</th><th scope="col">État</th><th scope="col"><span class="visually-hidden">Action</span></th></tr>
              </thead>
              <tbody>
                @for (v of rows(); track v.id) {
                  <tr>
                    <th scope="row" class="name">{{ v.nom }}</th>
                    <td><span class="nature" [class.is-final]="v.nature === 'FINALE'">{{ v.nature === 'FINALE' ? 'Finale' : 'Provisoire' }}</span></td>
                    <td><span class="formats">@for (f of v.formats; track f) { <span class="fmt">{{ format[f] }}</span> }</span></td>
                    <td class="nowrap">{{ when(v.date) }}</td>
                    <td class="nowrap">{{ v.auteur }}</td>
                    <td><app-status-pill [status]="v.etat" [label]="etat[v.etat][0]" [tone]="etat[v.etat][1]" /></td>
                    <td class="end">
                      <button type="button" class="bo-btn bo-btn--sm bo-btn--ghost" disabled title="Téléchargement disponible avec la page « Rapports », en préparation.">
                        <app-icon name="download" [size]="15" /><span class="visually-hidden">Télécharger {{ v.nom }} (bientôt disponible)</span>
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </section>
  `,
  styleUrl: './recent-versions.css',
})
export class RecentVersions {
  readonly versions = input<ReportVersion[] | null>(null);
  readonly error = input(false);
  readonly year = input.required<number>();

  protected readonly rows = computed(() => [...(this.versions() ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3));
  protected readonly etat = ETAT;
  protected readonly format = FORMAT;
  protected readonly when = dateTime;
}
