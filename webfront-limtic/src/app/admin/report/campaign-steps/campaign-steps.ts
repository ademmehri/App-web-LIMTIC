import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { CampaignStatus, ReportCampaignDetail, TransitionCheck } from '../../../models/report.model';
import { CampaignRights } from '../../../report/campaign-rules';
import { CAMPAIGN_STEPS } from '../../../report/report-sections';
import { dateTime, shortDay } from '../report-format';

export type StepRequest = { kind: 'advance' | 'force'; from: CampaignStatus; to: CampaignStatus } | { kind: 'reopen' };

const ABOUT: Record<CampaignStatus, string> = {
  PREPARATION: 'L’administration fixe les dates, désigne un responsable pour chaque rubrique et reprend les données permanentes de l’année précédente. La fiche d’identité de la structure (F1) est mise à jour ; les contributeurs ne saisissent pas encore.',
  SAISIE: 'Les contributeurs saisissent leurs lignes dans les rubriques F1 à F18, puis les soumettent. Chaque ligne soumise est validée ou rejetée avec un motif ; les relances partent avant l’échéance.',
  REVUE: 'La saisie est close : seules les lignes rejetées peuvent être corrigées et soumises à nouveau. La direction relit le récapitulatif, valide le résumé (F2) et le budget (F18) ; les contrôles bloquants sont levés.',
  CLOTUREE: 'Les lignes validées sont verrouillées et la version finale du rapport peut être générée pour la DGRS. Aucune modification n’est possible sans réouverture motivée.',
};

const ACTION: Partial<Record<CampaignStatus, { label: string; icon: 'play' | 'eye' | 'lock' }>> = {
  PREPARATION: { label: 'Ouvrir la saisie', icon: 'play' },
  SAISIE: { label: 'Passer en revue', icon: 'eye' },
  REVUE: { label: 'Clôturer et verrouiller', icon: 'lock' },
};

/**
 * « Étapes de la campagne » : accordéon ARIA, une étape par phase. L'étape en cours est dépliée ; chaque
 * étape décrit ce qui se passe, les conditions de passage (calculées par le serveur, rafraîchies après
 * chaque action) et, pour l'étape en cours, l'action réservée à la direction.
 */
@Component({
  selector: 'app-campaign-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './campaign-steps.html',
  styleUrl: './campaign-steps.css',
})
export class CampaignSteps {
  readonly campaign = input.required<ReportCampaignDetail>();
  /** `null` : conditions en cours de chargement ou indisponibles. */
  readonly checks = input<TransitionCheck[] | null>(null);
  readonly checksError = input(false);
  readonly rights = input.required<CampaignRights>();
  readonly readOnly = input(false);
  readonly busy = input(false);

  readonly request = output<StepRequest>();

  private readonly index = computed(() => CAMPAIGN_STEPS.findIndex(s => s.key === this.campaign().statut));

  protected readonly open = linkedSignal<ReadonlySet<CampaignStatus>>(() => new Set([this.campaign().statut]));

  protected readonly steps = computed(() => {
    const c = this.campaign();
    const at = this.index();
    const closed = c.statut === 'CLOTUREE';
    const milestone = (k: CampaignStatus) => [...c.historique].reverse().find(h => h.etape === k) ?? null;
    const planned: Record<CampaignStatus, [string | null, string | null]> = {
      PREPARATION: [null, c.ouverture],
      SAISIE: [c.ouverture, c.finSaisie],
      REVUE: [c.finSaisie, c.finRevue],
      CLOTUREE: [c.cloturePrevue, null],
    };
    return CAMPAIGN_STEPS.map((s, i) => {
      const state: 'done' | 'current' | 'future' = i < at || (closed && i === at) ? 'done' : i === at ? 'current' : 'future';
      const m = milestone(s.key);
      const next = CAMPAIGN_STEPS[i + 1] ? milestone(CAMPAIGN_STEPS[i + 1].key) : null;
      const [start, end] = planned[s.key];
      let dates: string;
      if (s.key === 'CLOTUREE') dates = m && state === 'done' ? `Clôturée le ${shortDay(m.date)}` : start ? `Clôture prévue le ${shortDay(start)}` : 'Clôture à planifier';
      else if (state === 'done') dates = m && next ? `Du ${shortDay(m.date)} au ${shortDay(next.date)}` : next ? `Terminée le ${shortDay(next.date)}` : 'Terminée';
      else if (state === 'current') dates = `${m ? `Depuis le ${shortDay(m.date)}` : 'En cours'}${end ? ` · fin prévue le ${shortDay(end)}` : ''}`;
      else dates = start ? `À partir du ${shortDay(start)}` : 'Date à fixer';
      const check = this.checks()?.find(t => t.from === s.key) ?? null;
      return {
        key: s.key, n: i + 1, label: s.label, state, dates, about: ABOUT[s.key], check,
        milestone: state === 'done' || state === 'current' ? m : null,
        action: state === 'current' ? ACTION[s.key] ?? null : null,
        reopen: s.key === 'CLOTUREE' && closed,
      };
    });
  });

  protected toggle(k: CampaignStatus): void {
    this.open.update(set => {
      const next = new Set(set);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  /** Flèches haut/bas, Début et Fin entre les en-têtes de l'accordéon. */
  protected onKey(e: KeyboardEvent, i: number): void {
    const keys: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: CAMPAIGN_STEPS.length - 1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const target = (keys[e.key] + CAMPAIGN_STEPS.length) % CAMPAIGN_STEPS.length;
    const list = (e.currentTarget as HTMLElement).closest('ol')?.querySelectorAll<HTMLElement>('.step__toggle');
    list?.[target]?.focus();
  }

  protected advance(check: TransitionCheck): void {
    if (check.pret && !this.busy()) this.request.emit({ kind: 'advance', from: check.from, to: check.to });
  }

  protected force(check: TransitionCheck): void {
    this.request.emit({ kind: 'force', from: check.from, to: check.to });
  }

  protected reopen(): void {
    this.request.emit({ kind: 'reopen' });
  }

  protected missing(check: TransitionCheck): string {
    const bad = check.conditions.filter(c => !c.ok).map(c => c.label.toLowerCase());
    return check.mode === 'une' ? `Il faut au moins : ${check.conditions.map(c => c.label.toLowerCase()).join(', ou ')}.` : `Conditions manquantes : ${bad.join(' ; ')}.`;
  }

  protected readonly dateTime = dateTime;
  protected readonly shortDay = shortDay;
}
