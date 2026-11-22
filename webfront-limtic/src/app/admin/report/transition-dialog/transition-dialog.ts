import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { Icon, IconName } from '../../../shared/icon/icon';
import { CampaignStatus, ReportCampaignDetail, TransitionCheck } from '../../../models/report.model';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { StepRequest } from '../campaign-steps/campaign-steps';
import { plural, shortDay } from '../report-format';

/** Compteurs utilisés pour décrire les conséquences d'un passage. */
export interface TransitionStats {
  validated: number;
  locked: number;
  submitted: number;
  drafts: number;
  contributors: number;
}

const COPY: Record<Exclude<CampaignStatus, 'PREPARATION'>, { heading: string; confirm: string; icon: IconName }> = {
  SAISIE: { heading: 'Ouvrir la saisie ?', confirm: 'Ouvrir la saisie', icon: 'play' },
  REVUE: { heading: 'Passer la campagne en revue ?', confirm: 'Passer en revue', icon: 'eye' },
  CLOTUREE: { heading: 'Clôturer et verrouiller la campagne ?', confirm: 'Clôturer et verrouiller', icon: 'lock' },
};
const STEP_LABEL: Record<CampaignStatus, string> = { PREPARATION: 'préparation', SAISIE: 'saisie ouverte', REVUE: 'revue', CLOTUREE: 'clôture' };

/**
 * Confirmation d'un passage d'étape, d'un passage forcé ou d'une réouverture : résumé des conséquences,
 * conditions non remplies (passage forcé) et motif obligatoire (passage forcé, réouverture), journalisé.
 */
@Component({
  selector: 'app-transition-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ConfirmDialog],
  template: `
    @let c = copy();
    <app-confirm-dialog [heading]="c.heading" [message]="c.message" [confirmLabel]="c.confirm" [icon]="c.icon"
                        [tone]="request().kind === 'force' ? 'danger' : 'primary'" [busy]="busy()" (confirm)="submit()" (cancel)="cancel.emit()">
      <ul class="effects">
        @for (e of consequences(); track e) { <li><app-icon name="check" [size]="13" />{{ e }}</li> }
      </ul>
      @if (unmet().length) {
        <div class="unmet" role="note">
          <p class="unmet__title"><app-icon name="alert" [size]="14" /> Conditions non remplies</p>
          <ul>@for (u of unmet(); track u) { <li>{{ u }}</li> }</ul>
        </div>
      }
      @if (needsMotif()) {
        <div class="bo-field" [class.is-invalid]="error()">
          <label for="transition-motif">Motif<span class="bo-req" aria-hidden="true">*</span></label>
          <textarea id="transition-motif" rows="3" maxlength="400" required [value]="motif()" (input)="motif.set($any($event.target).value); error.set(false)"
                    [attr.aria-invalid]="error()" [attr.aria-describedby]="error() ? 'transition-motif-err' : 'transition-motif-hint'"></textarea>
          @if (error()) { <p class="bo-field__error" id="transition-motif-err" role="alert">Indiquez le motif : il est conservé dans le journal d’audit.</p> }
          @else { <p class="bo-field__hint" id="transition-motif-hint">Conservé dans le journal d’audit avec votre nom.</p> }
        </div>
      }
    </app-confirm-dialog>
  `,
  styles: `
    .effects { display: grid; gap: 8px; margin: 14px 0 0; padding: 0; list-style: none; font-size: 13.5px; line-height: 1.5; }
    .effects li { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 8px; }
    .effects app-icon { margin-top: 3px; color: var(--limtic-green-ink); }
    .unmet { margin-top: 14px; padding: 10px 14px; border-radius: 12px; background: var(--bo-danger-soft); color: var(--limtic-danger); font-size: 13px; }
    .unmet__title { display: flex; align-items: center; gap: 6px; margin: 0 0 4px; font-weight: 700; }
    .unmet ul { margin: 0; padding-left: 20px; }
  `,
})
export class TransitionDialog {
  readonly request = input.required<StepRequest>();
  readonly campaign = input.required<ReportCampaignDetail>();
  readonly check = input<TransitionCheck | null>(null);
  readonly stats = input.required<TransitionStats>();
  readonly busy = input(false);

  readonly confirm = output<{ motif: string | null }>();
  readonly cancel = output<void>();

  protected readonly motif = signal('');
  protected readonly error = signal(false);

  private readonly target = computed<CampaignStatus>(() => {
    const r = this.request();
    return r.kind === 'reopen' ? 'REVUE' : r.to;
  });

  protected readonly needsMotif = computed(() => this.request().kind !== 'advance');

  protected readonly copy = computed(() => {
    const r = this.request();
    const y = this.campaign().annee;
    if (r.kind === 'reopen') {
      return { heading: `Rouvrir la campagne ${y} ?`, confirm: 'Rouvrir la campagne', icon: 'undo' as IconName, message: 'La campagne repasse en revue. Réservé au super-administrateur.' };
    }
    const base = COPY[r.to as Exclude<CampaignStatus, 'PREPARATION'>];
    if (r.kind === 'force') {
      return { heading: `Forcer le passage en ${STEP_LABEL[r.to]} ?`, confirm: 'Forcer le passage', icon: 'alert' as IconName, message: 'Les conditions de passage ne sont pas toutes remplies. Le passage forcé est journalisé avec son motif.' };
    }
    return { ...base, message: `Campagne ${y} : vérifiez les conséquences avant de confirmer.` };
  });

  protected readonly consequences = computed(() => {
    const s = this.stats();
    const c = this.campaign();
    switch (this.request().kind === 'reopen' ? 'REOPEN' : this.target()) {
      case 'SAISIE': return [
        `Les contributeurs pourront saisir et soumettre leurs lignes dans les 18 rubriques${s.contributors ? ` (${plural(s.contributors, 'responsable désigné', 'responsables désignés')})` : ''}.`,
        c.finSaisie ? `La saisie se termine le ${shortDay(c.finSaisie)}.` : 'L’échéance de saisie n’est pas encore fixée.',
      ];
      case 'REVUE': return [
        'La saisie est close : seules les lignes rejetées pourront être corrigées et soumises à nouveau.',
        s.drafts ? `${plural(s.drafts, 'brouillon ne pourra', 'brouillons ne pourront')} plus être soumis.` : 'Aucun brouillon en cours.',
        s.submitted ? `${plural(s.submitted, 'ligne soumise reste', 'lignes soumises restent')} à valider pendant la revue.` : 'Aucune ligne soumise en attente.',
      ];
      case 'CLOTUREE': return [
        s.validated === 1 ? 'L’enregistrement validé sera verrouillé et ne pourra plus être modifié.'
          : s.validated ? `Les ${plural(s.validated, '', 'enregistrements validés')} seront verrouillés et ne pourront plus être modifiés.` : 'Aucun enregistrement validé à verrouiller.',
        ...(s.submitted + s.drafts ? [`${plural(s.submitted + s.drafts, 'ligne non validée ne figurera', 'lignes non validées ne figureront')} pas dans la version finale.`] : []),
        'La version finale du rapport pourra être générée.',
      ];
      case 'REOPEN': return [
        `${plural(s.locked, 'enregistrement verrouillé sera déverrouillé', 'enregistrements verrouillés seront déverrouillés')}.`,
        c.versionFinale ? `La version finale du ${shortDay(c.versionFinale.date)} reste archivée.` : 'Aucune version finale n’a été générée.',
        'Une nouvelle clôture sera nécessaire pour verrouiller à nouveau le rapport.',
      ];
      default: return [];
    }
  });

  protected readonly unmet = computed(() => {
    if (this.request().kind !== 'force') return [];
    return (this.check()?.conditions ?? []).filter(c => !c.ok).map(c => (c.detail ? `${c.label} : ${c.detail}` : c.label));
  });

  protected submit(): void {
    if (this.needsMotif() && !this.motif().trim()) { this.error.set(true); return; }
    this.confirm.emit({ motif: this.needsMotif() ? this.motif().trim() : null });
  }
}
