import {
  ChangeDetectionStrategy, Component, ElementRef, PLATFORM_ID, computed, effect, inject, input, output, signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { PublicationResponse } from '../../models/publication.model';
import { Icon } from '../../shared/icon/icon';
import { BrowserActions } from '../../researchers/browser-actions';
import { CITATION_FORMATS, CitationFormat, formatCitation } from '../citation-formats';

/** Fenêtre « Citer » (élément <dialog> natif : focus piégé et Échap gérés par le navigateur). */
@Component({
  selector: 'app-cite-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './cite-dialog.html',
  styleUrl: './cite-dialog.css',
})
export class CiteDialog {
  readonly publication = input<PublicationResponse | null>(null);
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly actions = inject(BrowserActions);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly formats = CITATION_FORMATS;
  protected readonly format = signal<CitationFormat>('apa');
  protected readonly copied = signal(false);
  protected readonly text = computed(() => {
    const p = this.publication();
    return p ? formatCitation(p, this.format()) : '';
  });

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (!this.isBrowser) return;
      if (this.publication() && !el.open) {
        this.copied.set(false);
        el.showModal();
      } else if (!this.publication() && el.open) {
        el.close();
      }
    });
  }

  protected async copy(): Promise<void> {
    this.copied.set(await this.actions.copy(this.text()));
  }

  protected setFormat(f: CitationFormat): void {
    this.format.set(f);
    this.copied.set(false);
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /** Clic sur le fond (hors du contenu) : fermeture. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }
}
