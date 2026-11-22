import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../../shared/icon/icon';
import { SummaryLineDetail } from '../../../../models/report.model';
import { SUMMARY_RULES } from '../../../../report/report-rules';
import { SUMMARY_LINE } from '../../../../report/report-sections.config';

const SHOWN = 12;

/** Détail d'une ligne du récapitulatif : règle de calcul en français et éléments comptés (lien vers chacun). */
@Component({
  selector: 'app-summary-row-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    @let d = def();
    <div class="details">
      <div class="rule">
        <p class="label">Règle de calcul</p>
        <p class="text">{{ rule() }}</p>
        @if (d.origine === 'a-confirmer') { <p class="hint"><app-icon name="info" [size]="13" /> Position de la ligne à confirmer sur le modèle 2025.</p> }
      </div>
      <div class="items">
        <p class="label">Éléments comptés <span class="count">{{ line().elements.length }}</span></p>
        @if (!line().elements.length) {
          <p class="text muted">{{ unavailable() ? 'La liste des éléments comptés sera fournie par le serveur.' : 'Aucun élément validé pour cette ligne.' }}</p>
        } @else {
          <ul class="list">
            @for (e of shown(); track e.ligne) {
              <li><a [routerLink]="['/admin/rapport', year(), 'formulaires', d.section]" [queryParams]="{ ligne: e.ligne }">{{ e.libelle }}</a></li>
            }
          </ul>
          @if (line().elements.length > shownCount) {
            <button type="button" class="more" (click)="all.set(!all())">{{ all() ? 'Réduire la liste' : 'Afficher les ' + line().elements.length + ' éléments' }}</button>
          }
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .details { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 20px 32px; padding: 16px 20px 18px 56px; background: #FAFBFA; }
    .label { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; color: var(--limtic-text-muted); font-size: 11.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
    .count { padding: 1px 7px; border-radius: var(--radius-pill); background: var(--bo-hover); font-size: 11px; letter-spacing: 0; }
    .text { margin: 0; font-size: 13.5px; line-height: 1.55; }
    .muted { color: var(--limtic-text-muted); }
    .hint { display: flex; align-items: center; gap: 6px; margin: 8px 0 0; color: var(--limtic-amber-ink); font-size: 12px; }
    .list { columns: 2 220px; column-gap: 24px; margin: 0; padding: 0; list-style: none; }
    .list li { break-inside: avoid; padding: 3px 0; font-size: 13px; }
    .list a { color: var(--limtic-text); text-decoration: none; }
    .list a:hover { color: var(--limtic-green-ink); text-decoration: underline; text-underline-offset: 3px; }
    .more { margin-top: 8px; padding: 0; border: 0; background: none; color: var(--limtic-green-ink); font: inherit; font-size: 13px; font-weight: 650; cursor: pointer; }
    .more:hover { text-decoration: underline; text-underline-offset: 3px; }
    @media (max-width: 760px) { .details { grid-template-columns: minmax(0, 1fr); padding-left: 16px; } }
  `,
})
export class SummaryRowDetails {
  readonly line = input.required<SummaryLineDetail>();
  readonly year = input.required<number>();
  /** Récapitulatif calculé dans le navigateur : pas de liste d'éléments. */
  readonly unavailable = input(false);

  protected readonly shownCount = SHOWN;
  protected readonly all = signal(false);
  protected readonly def = computed(() => SUMMARY_LINE.get(this.line().code)!);
  protected readonly rule = computed(() => (SUMMARY_RULES.find(r => r.key === this.def().key)?.regle ?? '').replace('31/12', `31/12/${this.year()}`));
  protected readonly shown = computed(() => (this.all() ? this.line().elements : this.line().elements.slice(0, SHOWN)));
}
