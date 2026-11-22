import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';

import { Icon, IconName } from '../../../shared/icon/icon';
import { ReportRecord, SectionCode } from '../../../models/report.model';
import { RECORD_STATE_LABEL, RecordMove, daysSince, isStale } from '../../../report/campaign-rules';
import { Avatar } from '../../ui/avatar/avatar';
import { dayMonth } from '../report-format';

export type CardAction = RecordMove | 'open';

const TYPE_ICON: Partial<Record<SectionCode, IconName>> = {
  F1: 'building', F2: 'file', F7: 'book', F8: 'book', F9: 'book', F10: 'award', F11: 'award', F15: 'calendar',
  F16: 'briefcase', F17: 'flask', F18: 'chart',
};

const ACTION_LABEL: Record<CardAction, string> = { open: 'Ouvrir', submit: 'Soumettre', validate: 'Valider', reject: 'Rejeter…' };

/**
 * Carte d'un enregistrement : personne concernée (ou icône du type), intitulé, rubrique, axe, auteur et date ;
 * pastille ambre si la ligne attend depuis plus de 7 jours, marque rouge et motif si elle a été rejetée.
 * Menu « ⋯ » : alternative au glisser-déposer. Version condensée : une ligne.
 */
@Component({
  selector: 'app-record-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar],
  templateUrl: './record-card.html',
  styleUrls: ['./record-card.css', './record-card-menu.css'],
  host: { '(document:click)': 'onDocClick($event)' },
})
export class RecordCard {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly record = input.required<ReportRecord>();
  readonly condensed = input(false);
  /** Mouvements possibles depuis le menu (selon le rôle et l'étape). */
  readonly moves = input<RecordMove[]>([]);
  readonly selectable = input(false);
  readonly selected = input(false);
  /** Carte saisie au clavier, en cours de déplacement. */
  readonly grabbed = input(false);
  /** Identifiant des consignes clavier du tableau. */
  readonly describedBy = input<string | null>(null);

  readonly action = output<CardAction>();
  readonly selectChange = output<boolean>();
  readonly dragStart = output<DragEvent>();
  readonly dragEnd = output<void>();

  protected readonly menuOpen = signal(false);

  protected readonly view = computed(() => {
    const r = this.record();
    const stale = isStale(r);
    return {
      icon: TYPE_ICON[r.section] ?? 'file',
      date: dayMonth(r.etat === 'SOUMIS' && r.soumisLe ? r.soumisLe : r.valideLe ?? r.creeLe),
      dateVerb: r.etat === 'SOUMIS' ? 'soumis le' : r.valideLe ? 'validé le' : 'saisi le',
      stale: stale && r.soumisLe ? `${daysSince(r.soumisLe)} j d’attente` : null,
      rejected: r.etat === 'REJETE',
      author: r.auteur.replace(/^(\S)\S*\s+/, '$1. '),
      label: `${r.intitule}, rubrique ${r.section}, ${RECORD_STATE_LABEL[r.etat].toLowerCase()}, saisi par ${r.auteur}, ${r.etat === 'SOUMIS' ? 'soumis' : r.valideLe ? 'validé' : 'saisi'} le ${dayMonth(r.etat === 'SOUMIS' && r.soumisLe ? r.soumisLe : r.valideLe ?? r.creeLe)}`,
    };
  });

  protected readonly items = computed<CardAction[]>(() => ['open', ...this.moves()]);
  protected readonly draggable = computed(() => this.moves().length > 0);
  protected readonly actionLabel = ACTION_LABEL;

  protected toggleMenu(e: Event): void {
    e.stopPropagation();
    this.menuOpen.update(v => !v);
    if (this.menuOpen()) queueMicrotask(() => this.menuItems()[0]?.focus());
  }

  protected run(a: CardAction): void {
    this.closeMenu(true);
    this.action.emit(a);
  }

  protected onMenuKey(e: KeyboardEvent): void {
    const items = this.menuItems();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 };
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.stopPropagation();
      if (e.key === 'Escape') e.preventDefault();
      this.closeMenu(e.key === 'Escape');
    } else if (e.key in go) {
      e.preventDefault();
      items[(go[e.key] + items.length) % items.length]?.focus();
    }
    e.stopPropagation();
  }

  protected onDocClick(e: Event): void {
    if (this.menuOpen() && !this.host.nativeElement.querySelector('.menu-wrap')?.contains(e.target as Node)) this.menuOpen.set(false);
  }

  protected onDragStart(e: DragEvent): void {
    if (!this.draggable()) { e.preventDefault(); return; }
    e.dataTransfer?.setData('text/plain', this.record().id);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    this.dragStart.emit(e);
  }

  private closeMenu(refocus: boolean): void {
    this.menuOpen.set(false);
    if (refocus) this.host.nativeElement.querySelector<HTMLElement>('.menu-btn')?.focus();
  }

  private menuItems(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.menu [role="menuitem"]'));
  }
}
