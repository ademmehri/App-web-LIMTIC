import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

const TONES = ['teal', 'petrol', 'green', 'amber'] as const;

/** Photo ronde, ou initiales sur une teinte stable dérivée du nom. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (photo() && !broken()) {
      <img [src]="photo()" alt="" [attr.width]="size()" [attr.height]="size()" (error)="broken.set(true)" />
    } @else {
      <span aria-hidden="true">{{ initials() }}</span>
    }
  `,
  styleUrl: './avatar.css',
  host: { '[class]': '"avatar avatar--" + tone() + " avatar--" + size()' },
})
export class Avatar {
  readonly name = input.required<string>();
  readonly photo = input<string | null | undefined>(null);
  readonly size = input<24 | 32 | 36 | 40 | 64>(36);

  protected readonly broken = signal(false);
  protected readonly initials = computed(() =>
    this.name().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?');
  protected readonly tone = computed(() => {
    let h = 0;
    for (const c of this.name()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return TONES[h % TONES.length];
  });
}
