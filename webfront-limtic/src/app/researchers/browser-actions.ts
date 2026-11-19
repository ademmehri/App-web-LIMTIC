import { DOCUMENT, Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** Presse-papiers et téléchargement : sans effet côté serveur (SSR). */
@Injectable({ providedIn: 'root' })
export class BrowserActions {
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  async copy(text: string): Promise<boolean> {
    if (!this.isBrowser) return false;
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  download(filename: string, content: string, mime = 'text/plain'): void {
    this.downloadBlob(filename, new Blob([content], { type: `${mime};charset=utf-8` }));
  }

  downloadBlob(filename: string, blob: Blob): void {
    if (!this.isBrowser) return;
    const url = URL.createObjectURL(blob);
    const a = this.doc.createElement('a');
    a.href = url;
    a.download = filename;
    this.doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
