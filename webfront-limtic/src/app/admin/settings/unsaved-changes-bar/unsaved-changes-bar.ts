import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';

/** Barre collée en bas de l'écran tant que des modifications ne sont pas enregistrées. */
@Component({
  selector: 'app-unsaved-changes-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="bar" role="region" aria-label="Modifications non enregistrées">
      <p class="bar__text" role="status">
        <span class="dot" aria-hidden="true"></span>
        Modifications non enregistrées
        @if (!valid()) { <span class="bar__warn">· corrigez les champs signalés</span> }
      </p>
      <button type="button" class="bo-btn bo-btn--ghost bar__cancel" [disabled]="busy()" (click)="discard.emit()">Annuler</button>
      <button type="button" class="bo-btn bo-btn--primary" [disabled]="busy()" [attr.aria-disabled]="!valid()" (click)="save.emit()">
        @if (busy()) { <span class="bo-spinner" aria-hidden="true"></span> } @else { <app-icon name="check" [size]="16" /> }
        Enregistrer
      </button>
    </div>
  `,
  styleUrl: './unsaved-changes-bar.css',
})
export class UnsavedChangesBar {
  readonly busy = input(false);
  readonly valid = input(true);

  readonly save = output<void>();
  readonly discard = output<void>();
}
