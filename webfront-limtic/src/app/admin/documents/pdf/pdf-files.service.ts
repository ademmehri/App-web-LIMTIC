import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { PDFDocumentProxy } from 'pdfjs-dist';

import { DocumentService } from '../../../services/document.service';

type PdfJs = typeof import('pdfjs-dist');

/** Au-delà, pas de vignette : l'icône PDF reste affichée (évite de télécharger de gros fichiers). */
const THUMB_MAX_BYTES = 25 * 1024 * 1024;
const BUFFER_CACHE = 3;
const PARALLEL = 2;
const THUMB_WIDTH = 360;

/**
 * Accès aux PDF côté navigateur : pdf.js (paquet local, worker servi par l'application sous
 * `assets/pdfjs/`), cache des derniers fichiers et des vignettes de première page.
 * Rien n'est chargé pendant le rendu serveur.
 */
@Injectable({ providedIn: 'root' })
export class PdfFiles {
  private readonly documents = inject(DocumentService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly base = inject(DOCUMENT).baseURI;

  private lib: Promise<PdfJs> | null = null;
  private readonly buffers = new Map<number, Promise<ArrayBuffer>>();
  private readonly thumbs = new Map<number, Promise<string | null>>();
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  get available(): boolean {
    return this.browser;
  }

  /** Ouvre le PDF d'un document ; l'appelant le ferme avec `destroy()`. */
  async open(id: number): Promise<PDFDocumentProxy> {
    const [lib, buffer] = await Promise.all([this.pdfjs(), this.bytes(id)]);
    const asset = (path: string) => new URL(`assets/pdfjs/${path}`, this.base).href;
    return lib.getDocument({
      data: new Uint8Array(buffer.slice(0)),
      isEvalSupported: false,
      cMapUrl: asset('cmaps/'),
      standardFontDataUrl: asset('standard_fonts/'),
      wasmUrl: asset('wasm/'),
    }).promise;
  }

  /** Vignette (data URL JPEG) de la première page, `null` si indisponible. */
  thumbnail(id: number, size: number | undefined): Promise<string | null> {
    if (!this.browser || (size ?? 0) > THUMB_MAX_BYTES) return Promise.resolve(null);
    let job = this.thumbs.get(id);
    if (!job) {
      job = this.slot(() => this.renderThumbnail(id)).catch(() => null);
      this.thumbs.set(id, job);
    }
    return job;
  }

  forget(id: number): void {
    this.buffers.delete(id);
    this.thumbs.delete(id);
  }

  pdfjs(): Promise<PdfJs> {
    this.lib ??= import('pdfjs-dist').then(lib => {
      lib.GlobalWorkerOptions.workerSrc = new URL('assets/pdfjs/pdf.worker.min.mjs', this.base).href;
      return lib;
    });
    return this.lib;
  }

  private bytes(id: number): Promise<ArrayBuffer> {
    let job = this.buffers.get(id);
    if (job) {
      this.buffers.delete(id);
    } else {
      job = firstValueFrom(this.documents.bytes(id));
      job.catch(() => this.buffers.delete(id));
    }
    this.buffers.set(id, job);
    while (this.buffers.size > BUFFER_CACHE) this.buffers.delete(this.buffers.keys().next().value!);
    return job;
  }

  private async renderThumbnail(id: number): Promise<string | null> {
    const pdf = await this.open(id);
    try {
      const page = await pdf.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: THUMB_WIDTH / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      return canvas.toDataURL('image/jpeg', 0.82);
    } finally {
      void pdf.destroy();
    }
  }

  private async slot<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= PARALLEL) await new Promise<void>(resolve => this.waiting.push(resolve));
    this.active++;
    try {
      return await task();
    } finally {
      this.active--;
      this.waiting.shift()?.();
    }
  }
}
