import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { fullDate } from '../message-format';

const MAX = 1000;
let seq = 0;

/** Note interne d'un message : qui a traité la demande et comment. Visible seulement dans le back-office. */
@Component({
  selector: 'app-internal-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="note">
      <label class="note__label" [for]="id">
        <app-icon name="edit" [size]="15" /> Note interne
        <span class="note__private">visible seulement dans l’espace d’administration</span>
      </label>
      <textarea [id]="id" rows="3" [attr.maxlength]="max" placeholder="Ex. : réponse envoyée le 21/11 avec le dossier de candidature."
                [value]="draft()" (input)="draft.set($any($event.target).value)" (keydown.escape)="$event.stopPropagation()"
                [attr.aria-describedby]="id + '-m'"></textarea>
      <div class="note__foot">
        <p [id]="id + '-m'" class="note__meta">
          @if (author() && updated()) { Dernière note : {{ author() }}, {{ when() }} } @else { Aucune note pour ce message. }
        </p>
        @if (changed()) {
          <button type="button" class="bo-btn bo-btn--sm bo-btn--ghost" [disabled]="busy()" (click)="draft.set(note() ?? '')">Annuler</button>
        }
        <button type="button" class="bo-btn bo-btn--sm" [disabled]="!changed() || busy()" (click)="save.emit(draft().trim())">
          @if (busy()) { <span class="bo-spinner" aria-hidden="true"></span> }
          Enregistrer la note
        </button>
      </div>
    </div>
  `,
  styleUrl: './internal-note.css',
})
export class InternalNote {
  protected readonly id = `in-${++seq}`;
  protected readonly max = MAX;

  readonly note = input<string | null | undefined>(null);
  readonly author = input<string | null | undefined>(null);
  readonly updated = input<string | null | undefined>(null);
  readonly busy = input(false);

  readonly save = output<string>();

  protected readonly draft = signal('');
  protected readonly changed = computed(() => this.draft().trim() !== (this.note() ?? '').trim());
  protected readonly when = computed(() => (this.updated() ? fullDate(this.updated()!) : ''));

  constructor() {
    effect(() => {
      const n = this.note() ?? '';
      untracked(() => this.draft.set(n));
    });
  }
}
