import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CinKind, MemberCinService, isMaskedCin } from '../../services/member-cin.service';
import { Icon } from '../../shared/icon/icon';

/**
 * CIN masqué (« •••• 1234 »). Le back ne renvoie que la forme masquée : « Afficher » demande le CIN en clair
 * (GET /api/admin/{type}/{id}/cin, journalisé) quand `kind` et `memberId` sont fournis ; sinon pas de bouton.
 */
@Component({
  selector: 'app-cin-mask',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (cin(); as value) {
      <span class="value">{{ clear() ?? masked() }}</span>
      @if (canReveal()) {
      <button type="button" class="toggle" [attr.aria-pressed]="shown()" aria-label="Afficher le CIN"
              (click)="$event.stopPropagation(); toggle()">
        <app-icon [name]="shown() ? 'eyeOff' : 'eye'" [size]="16" />
      </button>
      }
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
  readonly kind = input<CinKind | null>(null);
  readonly memberId = input<number | null>(null);
  private readonly api = inject(MemberCinService);
  protected readonly shown = signal(false);
  private readonly fetched = signal<string | null>(null);
  protected readonly masked = computed(() => (isMaskedCin(this.cin()) ? this.cin()! : `•••• ${(this.cin() ?? '').slice(-4)}`));
  /** Valeur en clair déjà connue (données de démonstration locales) ou obtenue du back. */
  protected readonly canReveal = computed(() => !isMaskedCin(this.cin()) || (this.kind() != null && this.memberId() != null));
  protected readonly clear = computed(() => (!this.shown() ? null : isMaskedCin(this.cin()) ? this.fetched() : this.cin()));

  protected toggle(): void {
    const show = !this.shown();
    this.shown.set(show);
    if (show && isMaskedCin(this.cin()) && !this.fetched()) {
      this.api.reveal(this.kind()!, this.memberId()!).subscribe({ next: c => this.fetched.set(c), error: () => this.shown.set(false) });
    }
  }
}
