import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output,
  signal, viewChild,
} from '@angular/core';
import { Icon, IconName } from '../../shared/icon/icon';

export type StudentAction = 'edit' | 'defend' | 'archive';

let uid = 0;

/** Menu « ⋯ » d'une fiche (administration) : Modifier, Marquer comme soutenu, Archiver. */
@Component({
  selector: 'app-student-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './student-actions.html',
  styleUrl: './student-actions.css',
  host: { '(document:click)': 'onDocumentClick($event)' },
})
export class StudentActions {
  readonly name = input.required<string>();
  /** Libellé de l'action de soutenance ; `null` si le parcours est terminé. */
  readonly defendLabel = input<string | null>(null);
  /** « up » : ouverture vers le haut (dernières lignes d'un tableau à défilement). */
  readonly placement = input<'down' | 'up'>('down');
  readonly action = output<StudentAction>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');

  protected readonly id = `student-actions-${++uid}`;
  protected readonly open = signal(false);

  protected readonly items = computed<{ action: StudentAction; label: string; icon: IconName }[]>(() => {
    const defend = this.defendLabel();
    return [
      { action: 'edit', label: 'Modifier', icon: 'edit' },
      ...(defend ? [{ action: 'defend' as const, label: defend, icon: 'award' as const }] : []),
      { action: 'archive', label: 'Archiver', icon: 'archive' },
    ];
  });

  protected toggle(event: Event): void {
    event.stopPropagation();
    if (this.open()) this.close(false);
    else this.show(event);
  }

  protected show(event: Event): void {
    event.preventDefault();
    this.open.set(true);
    afterNextRender(() => this.focusItem(0), { injector: this.injector });
  }

  private close(focusTrigger: boolean): void {
    this.open.set(false);
    if (focusTrigger) this.trigger().nativeElement.focus();
  }

  protected choose(action: StudentAction, event: Event): void {
    event.stopPropagation();
    this.close(true);
    this.action.emit(action);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const buttons = this.buttons();
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const target: Record<string, number> = {
      ArrowDown: (current + 1) % buttons.length,
      ArrowUp: (current - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    };
    if (event.key in target) {
      event.preventDefault();
      this.focusItem(target[event.key]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    } else if (event.key === 'Tab') {
      this.close(false);
    }
  }

  private buttons(): HTMLButtonElement[] {
    return [...(this.menu()?.nativeElement.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
  }

  private focusItem(index: number): void {
    this.buttons()[index]?.focus();
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close(false);
  }
}
