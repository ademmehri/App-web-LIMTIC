import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { ReportCampaign } from '../../../models/report.model';
import { daysLeft } from '../../../report/report-sections';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { CampaignStepper } from '../campaign-stepper/campaign-stepper';
import { plural, shortDay } from '../report-format';

export interface ReminderTarget {
  nom: string;
  retard: number;
}

type Pending = { kind: 'remind' } | null;

/**
 * En-tête de la campagne : titre et année (années précédentes en lecture seule), frise des étapes,
 * compte à rebours, relance des contributeurs ; les étapes se pilotent depuis l'écran « Campagne ».
 */
@Component({
  selector: 'app-campaign-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ConfirmDialog, CampaignStepper],
  templateUrl: './campaign-header.html',
  styleUrls: ['./campaign-header.css', './campaign-header-actions.css'],
})
export class CampaignHeader {
  readonly year = input.required<number>();
  readonly years = input.required<number[]>();
  readonly campaign = input<ReportCampaign | null>(null);
  readonly firstName = input('');
  /** Administrateur ou directeur : lien vers le pilotage de la campagne. */
  readonly canManage = input(false);
  /** Relancer les contributeurs en retard. */
  readonly canRemind = input(false);
  readonly readOnly = input(false);
  readonly late = input<ReminderTarget[]>([]);
  readonly busy = input(false);

  readonly yearChange = output<number>();
  readonly remind = output<{ destinataires: string[]; message: string }>();

  protected readonly pending = signal<Pending>(null);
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

  protected readonly showRemind = computed(() => {
    const s = this.campaign()?.statut;
    return this.canRemind() && !this.readOnly() && (s === 'SAISIE' || s === 'REVUE');
  });

  protected ask(p: Pending): void {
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
