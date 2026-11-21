import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';

import { DeliverableStatus } from '../../../models/project.model';
import { DELIVERABLE_LABEL, DELIVERABLE_STATUSES, fullName, isOverdue } from '../../../projects/project-utils';
import { Icon } from '../../../shared/icon/icon';
import { Avatar } from '../../ui/avatar/avatar';
import { DeliverableRow, dueLabel } from '../project-admin-labels';

export interface DeliverableMove {
  item: DeliverableRow;
  statut: DeliverableStatus;
}

/**
 * Kanban des livrables : quatre colonnes, glisser-déposer entre colonnes.
 * Au clavier : Alt + flèche gauche/droite déplace la carte ciblée, ou menu « ⋯ › Déplacer vers ».
 */
@Component({
  selector: 'app-deliverables-kanban',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar],
  templateUrl: './deliverables-kanban.html',
  styleUrls: ['./deliverables-kanban.css', './deliverables-kanban-card.css'],
  host: { '(document:click)': 'onDocumentClick($event)', '(document:keydown.escape)': 'menu.set(null)' },
})
export class DeliverablesKanban {
  readonly items = input.required<DeliverableRow[]>();
  readonly now = input.required<Date>();
  readonly canEdit = input(true);

  readonly move = output<DeliverableMove>();
  readonly add = output<DeliverableStatus>();
  readonly edit = output<DeliverableRow>();
  readonly remove = output<DeliverableRow>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly statuses = DELIVERABLE_STATUSES;
  protected readonly label = DELIVERABLE_LABEL;
  protected readonly fullName = fullName;
  protected readonly dueLabel = dueLabel;
  protected readonly menu = signal<number | null>(null);
  protected readonly dragging = signal<number | null>(null);
  protected readonly over = signal<DeliverableStatus | null>(null);
  protected readonly announce = signal('');

  protected readonly columns = computed(() => DELIVERABLE_STATUSES.map(s => ({
    status: s,
    items: this.items().filter(d => d.statut === s).sort((a, b) => (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999')),
  })));

  protected late(d: DeliverableRow): boolean {
    return isOverdue(d, this.now());
  }

  // ── Glisser-déposer ────────────────────────────────────────────────
  protected onDragStart(event: DragEvent, d: DeliverableRow): void {
    if (!this.canEdit()) return;
    this.dragging.set(d.id);
    event.dataTransfer?.setData('text/plain', String(d.id));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  protected onDragOver(event: DragEvent, status: DeliverableStatus): void {
    if (this.dragging() === null) return;
    event.preventDefault();
    this.over.set(status);
  }

  protected onDrop(event: DragEvent, status: DeliverableStatus): void {
    event.preventDefault();
    const id = this.dragging() ?? Number(event.dataTransfer?.getData('text/plain'));
    const item = this.items().find(d => d.id === id);
    this.endDrag();
    if (item && item.statut !== status) this.emitMove(item, status);
  }

  protected endDrag(): void {
    this.dragging.set(null);
    this.over.set(null);
  }

  // ── Clavier et menu ────────────────────────────────────────────────
  protected onCardKey(event: KeyboardEvent, d: DeliverableRow): void {
    if (!event.altKey || !this.canEdit() || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
    event.preventDefault();
    const i = DELIVERABLE_STATUSES.indexOf(d.statut) + (event.key === 'ArrowRight' ? 1 : -1);
    if (i < 0 || i >= DELIVERABLE_STATUSES.length) return;
    this.emitMove(d, DELIVERABLE_STATUSES[i]);
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-card="${d.id}"]`)?.focus());
  }

  protected toggleMenu(event: Event, id: number): void {
    event.stopPropagation();
    this.menu.set(this.menu() === id ? null : id);
  }

  protected moveTo(d: DeliverableRow, status: DeliverableStatus): void {
    this.menu.set(null);
    this.emitMove(d, status);
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.menu() !== null && !(event.target as HTMLElement).closest('.menu')) this.menu.set(null);
  }

  private emitMove(item: DeliverableRow, statut: DeliverableStatus): void {
    this.move.emit({ item, statut });
    this.announce.set(`« ${item.titre} » déplacé dans « ${DELIVERABLE_LABEL[statut]} ».`);
  }
}
