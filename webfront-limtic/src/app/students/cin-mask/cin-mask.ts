import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Icon } from '../../shared/icon/icon';

/** CIN masqué par défaut (« •••• 1234 »), affichable à la demande. Administration uniquement. */
@Component({
  selector: 'app-cin-mask',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (cin(); as value) {
      <span class="value">{{ shown() ? value : masked() }}</span>
      <button type="button" class="toggle" [attr.aria-pressed]="shown()" aria-label="Afficher le CIN"
              (click)="$event.stopPropagation(); shown.set(!shown())">
        <app-icon [name]="shown() ? 'eyeOff' : 'eye'" [size]="16" />
      </button>
    } @else {
      <span class="missing">CIN non renseigné</span>
    }
  `,
  styles: `
    :host { position: relative; z-index: 1; display: inline-flex; align-items: center; gap: 4px; }
    .value { font-variant-numeric: tabular-nums; letter-spacing: 0.04em; white-space: nowrap; }
    .missing { color: var(--limtic-text-muted); }
    .toggle {
      display: grid; place-items: center; width: 28px; height: 28px; padding: 0;
      border: 0; border-radius: 50%; background: none; color: var(--limtic-text-muted); cursor: pointer;
    }
    .toggle:hover { background: var(--limtic-bg); color: var(--limtic-text); }
  `,
})
export class CinMask {
  readonly cin = input<string | null>(null);
  protected readonly shown = signal(false);
  protected readonly masked = computed(() => `•••• ${(this.cin() ?? '').slice(-4)}`);
}
