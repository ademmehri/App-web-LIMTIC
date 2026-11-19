import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { initials } from '../researcher-labels';

/**
 * Photo d'une personne, ou ses initiales sur le dégradé LIMTIC si la photo
 * est absente ou ne se charge pas. `tone="muted"` : initiales grises
 * (auteurs extérieurs au laboratoire). `tone="soft"` : teinte claire de la
 * charte (vert, teal ou pétrole), stable pour un même nom ; `tone="green"` : toujours vert clair.
 */
@Component({
  selector: 'app-researcher-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'avatar',
    '[class.avatar--portrait]': 'shape() === "portrait"',
    '[class.avatar--muted]': 'tone() === "muted"',
    '[attr.data-hue]': 'tone() === "soft" ? hue() : tone() === "green" ? 0 : null',
    '[style.--avatar-size.px]': 'size()',
  },
  template: `
    @if (photoUrl() && !failed()) {
      <img [src]="photoUrl()" [alt]="alt()" [attr.width]="size()" [attr.height]="size()"
           loading="lazy" decoding="async" (error)="failed.set(true)" />
    } @else {
      <span class="avatar__initials" [attr.role]="alt() ? 'img' : null"
            [attr.aria-label]="alt() || null" [attr.aria-hidden]="alt() ? null : 'true'">{{ letters() }}</span>
    }
  `,
  styleUrl: './researcher-avatar.css',
})
export class ResearcherAvatar {
  readonly prenom = input.required<string>();
  readonly nom = input.required<string>();
  readonly photoUrl = input<string | null>(null);
  readonly size = input(40);
  readonly shape = input<'round' | 'portrait'>('round');
  readonly tone = input<'brand' | 'muted' | 'soft' | 'green'>('brand');
  /** Texte alternatif ; vide si le nom est déjà écrit à côté. */
  readonly alt = input('');

  protected readonly failed = signal(false);
  protected readonly letters = computed(() => initials(this.prenom(), this.nom()));
  protected readonly hue = computed(() => {
    const key = `${this.prenom()}${this.nom()}`;
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return h % 3;
  });
}
