import {
  ChangeDetectionStrategy, Component, ElementRef, afterNextRender, effect, inject, input, signal, untracked,
} from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { PdfFiles } from '../pdf/pdf-files.service';

/**
 * Aperçu de la première page, généré dans le navigateur quand la carte devient visible.
 * En attendant (ou si le PDF est trop lourd, inaccessible ou en cours d'extraction) : feuille PDF sobre.
 */
@Component({
  selector: 'app-document-thumbnail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (src(); as url) {
      <img [src]="url" alt="" decoding="async" (load)="loaded.set(true)" [class.is-in]="loaded()" />
    } @else {
      <span class="sheet" aria-hidden="true">
        <span class="sheet__fold"></span>
        <app-icon name="file" [size]="26" />
        <span class="sheet__tag">PDF</span>
        <span class="sheet__lines"><i></i><i></i><i></i></span>
      </span>
    }
  `,
  styleUrl: './document-thumbnail.css',
})
export class DocumentThumbnail {
  private readonly pdf = inject(PdfFiles);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly documentId = input.required<number>();
  readonly size = input<number | undefined>(undefined);
  /** Faux tant que le fichier n'est pas exploitable (en traitement, échec) ; la vignette se charge dès qu'il le devient. */
  readonly enabled = input(true);

  protected readonly src = signal<string | null>(null);
  protected readonly loaded = signal(false);
  private readonly rendered = signal(false);

  constructor() {
    afterNextRender(() => this.rendered.set(true));

    effect(onCleanup => {
      if (!this.rendered() || !this.enabled() || untracked(this.src) || typeof IntersectionObserver === 'undefined') return;
      const id = this.documentId();
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(e => e.isIntersecting)) return;
        observer.disconnect();
        void this.pdf.thumbnail(id, untracked(this.size)).then(url => this.src.set(url));
      }, { rootMargin: '200px' });
      observer.observe(this.host.nativeElement);
      onCleanup(() => observer.disconnect());
    });
  }
}
