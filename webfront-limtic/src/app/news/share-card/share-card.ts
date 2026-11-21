import { ChangeDetectionStrategy, Component, DestroyRef, PLATFORM_ID, computed, inject, input, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { Icon } from '../../shared/icon/icon';

let seq = 0;

/** Pictogrammes des réseaux (tracés officiels simplifiés, 24 × 24). */
const PATHS = {
  linkedin: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
  x: 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z',
};

/** « Partager » : copier le lien, LinkedIn, Facebook, X (liens de partage, sans script tiers). */
@Component({
  selector: 'app-share-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="share" [attr.aria-labelledby]="id">
      <h2 class="share__title" [id]="id">Partager</h2>
      <ul class="share__list">
        <li>
          <button type="button" class="share__btn" (click)="copy()">
            <app-icon [name]="copied() ? 'check' : 'link'" [size]="17" />
            <span class="visually-hidden">Copier le lien</span>
          </button>
        </li>
        @for (n of networks(); track n.key) {
          <li>
            <a class="share__btn" [href]="n.href" target="_blank" rel="noopener noreferrer">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path [attr.d]="n.path" /></svg>
              <span class="visually-hidden">Partager sur {{ n.label }} (nouvel onglet)</span>
            </a>
          </li>
        }
      </ul>
      <p class="share__status" role="status">{{ copied() ? 'Lien copié dans le presse-papiers.' : '' }}</p>
    </section>
  `,
  styleUrl: './share-card.css',
})
export class ShareCard {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly id = `share-${++seq}`;

  readonly url = input.required<string>();
  readonly title = input.required<string>();

  protected readonly copied = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly networks = computed(() => {
    const u = encodeURIComponent(this.url());
    const t = encodeURIComponent(this.title());
    return [
      { key: 'linkedin', label: 'LinkedIn', path: PATHS.linkedin, href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
      { key: 'facebook', label: 'Facebook', path: PATHS.facebook, href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
      { key: 'x', label: 'X', path: PATHS.x, href: `https://x.com/intent/post?url=${u}&text=${t}` },
    ];
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected async copy(): Promise<void> {
    if (!this.isBrowser) return;
    try {
      await navigator.clipboard.writeText(this.url());
      this.copied.set(true);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.copied.set(false), 2500);
    } catch {
      this.copied.set(false);
    }
  }
}
