import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, computed, inject, input, output, signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { DocumentDto, DocumentVisibilite, VisibilityChoice } from '../../../models/document.model';
import { Icon } from '../../../shared/icon/icon';
import { VISIBILITY_META, VISIBILITY_ORDER, activeEmbargo } from '../document-format';

let seq = 0;

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * « Visibilité du document ». L'embargo du back cache un document public jusqu'à une date :
 * « Privé » + date de fin d'embargo envoie donc la visibilité visée accompagnée de cette date.
 */
@Component({
  selector: 'app-visibility-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Icon],
  templateUrl: './visibility-dialog.html',
  styleUrls: ['./visibility-dialog.css', './visibility-options.css'],
})
export class VisibilityDialog implements OnInit, AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly previous = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  protected readonly id = `vd-${++seq}`;

  /** Documents concernés (un seul, ou une sélection du tableau). */
  readonly documents = input.required<DocumentDto[]>();
  readonly busy = input(false);
  /** Libellé du bouton principal (« Enregistrer », « Enregistrer et publier »). */
  readonly confirmLabel = input('Enregistrer');

  readonly save = output<VisibilityChoice>();
  readonly cancel = output<void>();

  protected readonly options = VISIBILITY_ORDER.map(key => ({ key, ...VISIBILITY_META[key] }));
  protected readonly minDate = isoDay(new Date(Date.now() + 86_400_000));

  protected readonly choice = signal<DocumentVisibilite>('PRIVE');
  protected readonly embargoOn = signal(false);
  protected readonly embargoDate = signal('');
  protected readonly embargoTarget = signal<'PUBLIC' | 'PUBLIC_RESUME_SEUL'>('PUBLIC');
  protected readonly rights = signal(false);
  protected readonly tried = signal(false);

  protected readonly subject = computed(() => {
    const list = this.documents();
    return list.length === 1 ? null : `${list.length} documents sélectionnés`;
  });
  /** Le document finira visible du public : la confirmation des droits est obligatoire. */
  protected readonly needsRights = computed(() =>
    this.choice() === 'PUBLIC' || this.choice() === 'PUBLIC_RESUME_SEUL' || (this.choice() === 'PRIVE' && this.embargoOn()));
  protected readonly embargoError = computed(() => {
    if (this.choice() !== 'PRIVE' || !this.embargoOn()) return null;
    if (!this.embargoDate()) return 'Indiquez la date de fin d’embargo.';
    return this.embargoDate() < this.minDate ? 'La date doit être postérieure à aujourd’hui.' : null;
  });
  protected readonly valid = computed(() => !this.embargoError() && (!this.needsRights() || this.rights()));

  ngOnInit(): void {
    this.init();
  }

  ngAfterViewInit(): void {
    this.host.nativeElement.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus();
  }

  ngOnDestroy(): void {
    this.previous?.focus?.();
  }

  protected select(key: DocumentVisibilite): void {
    this.choice.set(key);
    if (key !== 'PRIVE') this.embargoOn.set(false);
  }

  protected submit(): void {
    this.tried.set(true);
    if (!this.valid() || this.busy()) return;
    if (this.choice() === 'PRIVE' && this.embargoOn()) {
      this.save.emit({ visibilite: this.embargoTarget(), dateFinEmbargo: `${this.embargoDate()}T00:00:00` });
    } else {
      this.save.emit({ visibilite: this.choice(), dateFinEmbargo: null });
    }
  }

  protected close(): void {
    if (!this.busy()) this.cancel.emit();
  }

  protected trap(e: KeyboardEvent): void {
    if (e.key !== 'Tab') return;
    const list = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(
      '.vd button:not([disabled]), .vd input:not([disabled]):not([type="radio"]), .vd input[type="radio"]:checked, .vd select'));
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  private init(): void {
    const list = this.documents();
    if (list.length !== 1) return;
    const d = list[0];
    const embargo = activeEmbargo(d);
    if (embargo && (d.visibilite === 'PUBLIC' || d.visibilite === 'PUBLIC_RESUME_SEUL')) {
      this.choice.set('PRIVE');
      this.embargoOn.set(true);
      this.embargoDate.set(isoDay(embargo));
      this.embargoTarget.set(d.visibilite);
      this.rights.set(true);
    } else {
      this.choice.set(d.visibilite);
      this.rights.set(d.visibilite === 'PUBLIC' || d.visibilite === 'PUBLIC_RESUME_SEUL');
    }
  }
}
