import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';

import { DocumentDto, DocumentStatut } from '../../models/document.model';
import { DocumentService } from '../../services/document.service';
import { ToastService } from '../../shared/toast/toast.service';
import { displayTitle, isProcessing } from './document-format';

const INTERVAL = 5000;

/**
 * Suivi des documents en cours d'extraction : interrogation toutes les 5 s tant qu'il en reste,
 * suspendue quand l'onglet est caché ; toast quand un document devient prêt ou échoue.
 */
@Injectable({ providedIn: 'root' })
export class DocumentWatcher {
  private readonly documents = inject(DocumentService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly page = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  /** Documents dont le statut vient de changer (mise en avant de quelques secondes). */
  readonly changed = signal<ReadonlySet<number>>(new Set());

  private users = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private known = new Map<number, DocumentStatut>();

  /** Démarre le suivi ; la fonction renvoyée l'arrête (à appeler à la destruction de l'écran). */
  watch(): () => void {
    if (!this.browser) return () => undefined;
    this.users++;
    this.remember(this.documents.documents());
    this.timer ??= setInterval(() => this.tick(), INTERVAL);
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      if (--this.users === 0 && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    };
  }

  /** À appeler après un chargement manuel pour ne pas annoncer des changements déjà vus. */
  remember(list: DocumentDto[] | null): void {
    for (const d of list ?? []) this.known.set(d.id, d.statut);
  }

  private tick(): void {
    if (this.busy || this.page.visibilityState === 'hidden') return;
    const list = this.documents.documents();
    if (list && !list.some(isProcessing)) return;
    this.busy = true;
    this.documents.load().pipe(catchError(() => of(null))).subscribe(next => {
      this.busy = false;
      if (next) this.announce(next);
    });
  }

  private announce(list: DocumentDto[]): void {
    const moved: number[] = [];
    for (const d of list) {
      const before = this.known.get(d.id);
      if (before && before !== d.statut && isProcessing({ statut: before })) {
        moved.push(d.id);
        if (d.statut === 'A_VERIFIER') {
          this.toast.success(`« ${displayTitle(d)} » est prêt à être vérifié.`, {
            label: 'Vérifier', run: () => void this.router.navigate(['/admin/documents', d.id]),
          });
        } else if (d.statut === 'ECHEC') {
          this.toast.error(`L’extraction de « ${displayTitle(d)} » a échoué.`, {
            label: 'Voir', run: () => void this.router.navigate(['/admin/documents', d.id]),
          });
        }
      }
    }
    this.remember(list);
    if (!moved.length) return;
    this.changed.update(s => new Set([...s, ...moved]));
    setTimeout(() => this.changed.update(s => new Set([...s].filter(id => !moved.includes(id)))), 2000);
  }
}
