import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { CampaignStatus, ReportCampaign } from '../../../models/report.model';
import { daysLeft } from '../../../report/report-sections';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { CampaignStepper } from '../campaign-stepper/campaign-stepper';
import { plural, shortDay } from '../report-format';

export interface ReminderTarget {
  nom: string;
  retard: number;
}

type Pending = { kind: 'transition'; to: CampaignStatus } | { kind: 'reopen' } | { kind: 'remind' } | null;

const TRANSITIONS: Partial<Record<CampaignStatus, { to: CampaignStatus; label: string; heading: string; message: string }>> = {
  PREPARATION: { to: 'SAISIE', label: 'Ouvrir la campagne', heading: 'Ouvrir la saisie ?', message: 'Les contributeurs pourront saisir leurs lignes dans les 18 rubriques.' },
  SAISIE: { to: 'REVUE', label: 'Passer en revue', heading: 'Passer la campagne en revue ?', message: 'La saisie se termine : seules les corrections demandées restent possibles.' },
  REVUE: { to: 'CLOTUREE', label: 'Clôturer et verrouiller', heading: 'Clôturer et verrouiller la campagne ?', message: '' },
};

/**
 * En-tête de la campagne : titre et année (années précédentes en lecture seule), frise des étapes,
 * compte à rebours, actions selon le rôle et l'étape (avec confirmation).
 */
@Component({
  selector: 'app-campaign-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ConfirmDialog, CampaignStepper],
  templateUrl: './campaign-header.html',
  styleUrls: ['./campaign-header.css', './campaign-header-actions.css'],
})
export class CampaignHeader {
  readonly year = input.required<number>();
  readonly years = input.required<number[]>();
  readonly campaign = input<ReportCampaign | null>(null);
  readonly firstName = input('');
  /** Administrateur ou directeur : changer l'étape de la campagne. */
  readonly canManage = input(false);
  /** Relancer les contributeurs en retard. */
  readonly canRemind = input(false);
  readonly readOnly = input(false);
  readonly blocking = input<number | null>(null);
  readonly late = input<ReminderTarget[]>([]);
  readonly busy = input(false);

  readonly yearChange = output<number>();
  readonly transition = output<{ to: CampaignStatus; motif: string | null }>();
  readonly remind = output<{ destinataires: string[]; message: string }>();

  protected readonly pending = signal<Pending>(null);
  protected readonly motif = signal('');
  protected readonly motifError = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly message = signal('');

  protected readonly days = computed(() => {
    const c = this.campaign();
    return c && (c.statut === 'SAISIE' || c.statut === 'PREPARATION') ? daysLeft(c) : null;
  });
  protected readonly countdown = computed(() => {
    const d = this.days();
    if (d === null) return null;
    const date = shortDay(this.campaign()!.finSaisie);
    if (d > 0) return { text: `J-${d} avant la fin de la saisie`, detail: date, tone: d <= 7 ? 'warn' : 'ok' };
    if (d === 0) return { text: 'Fin de la saisie aujourd’hui', detail: date, tone: 'warn' };
    return { text: `Saisie terminée depuis ${plural(-d, 'jour', 'jours')}`, detail: date, tone: 'late' };
  });

  protected readonly next = computed(() => {
    const c = this.campaign();
    return c && !this.readOnly() && this.canManage() ? TRANSITIONS[c.statut] ?? null : null;
  });
  protected readonly canReopen = computed(() => this.campaign()?.statut === 'CLOTUREE' && this.canManage() && !this.readOnly());
  protected readonly showRemind = computed(() => {
    const s = this.campaign()?.statut;
    return this.canRemind() && !this.readOnly() && (s === 'SAISIE' || s === 'REVUE');
  });

  protected readonly closeMessage = computed(() => {
    const b = this.blocking();
    const base = 'Les données seront verrouillées et la version finale pourra être générée.';
    if (b === null) return `${base} Les contrôles n’ont pas pu être vérifiés.`;
    return b > 0 ? `Attention : ${plural(b, 'contrôle bloquant reste', 'contrôles bloquants restent')} à corriger. ${base}` : `Aucun contrôle bloquant. ${base}`;
  });

  protected ask(p: Pending): void {
    this.motif.set('');
    this.motifError.set(false);
    if (p?.kind === 'remind') {
      this.selected.set(new Set(this.late().map(l => l.nom)));
      this.message.set(`Bonjour,\n\nLa saisie du rapport d’activité ${this.year()} se termine le ${shortDay(this.campaign()?.finSaisie)}. `
        + 'Merci de compléter vos rubriques dans l’espace d’administration du laboratoire.\n\nCordialement,');
    }
    this.pending.set(p);
  }

  /** Ouvre la relance depuis une autre carte (« Contributeurs »). */
  openRemind(): void {
    this.ask({ kind: 'remind' });
  }

  protected confirm(): void {
    const p = this.pending();
    if (!p) return;
    if (p.kind === 'transition') this.transition.emit({ to: p.to, motif: null });
    if (p.kind === 'reopen') {
      if (!this.motif().trim()) { this.motifError.set(true); return; }
      this.transition.emit({ to: 'REVUE', motif: this.motif().trim() });
    }
    if (p.kind === 'remind') {
      const dest = [...this.selected()];
      if (!dest.length) return;
      this.remind.emit({ destinataires: dest, message: this.message().trim() });
    }
    this.pending.set(null);
  }

  protected toggle(nom: string, on: boolean): void {
    this.selected.update(s => {
      const next = new Set(s);
      if (on) next.add(nom); else next.delete(nom);
      return next;
    });
  }

  protected onYear(e: Event): void {
    this.yearChange.emit(Number((e.target as HTMLSelectElement).value));
  }
}
