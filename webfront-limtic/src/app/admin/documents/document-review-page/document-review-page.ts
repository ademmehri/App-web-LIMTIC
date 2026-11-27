import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';

import { StorageHelper } from '../../../helpers/storage.helper';
import {
  DocumentDto, DocumentHistorique, DocumentMetadata, DocumentPage, VisibilityChoice,
} from '../../../models/document.model';
import { DocumentService } from '../../../services/document.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminStore } from '../../core/admin-store.service';
import { LeaveGuarded } from '../../settings/settings-guard';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { LabPeople, LabPerson } from '../author-matcher/lab-people.service';
import { menuItemsFor } from '../document-actions';
import {
  displayTitle, failureReason, isProcessing, missingFields, parseDate, splitAuthors, splitKeywords, visibilityIcon, visibilitySummary,
} from '../document-format';
import { DocumentHistory } from '../document-history/document-history';
import { DocumentMenu } from '../document-menu/document-menu';
import { DocumentMetadataForm } from '../document-metadata-form/document-metadata-form';
import { DocumentOps } from '../document-ops.service';
import { DocumentStatus } from '../document-status/document-status';
import { DocumentWatcher } from '../document-watcher.service';
import { ExtractedTextPanel } from '../extracted-text-panel/extracted-text-panel';
import { PdfViewer } from '../pdf-viewer/pdf-viewer';
import { VisibilityDialog } from '../visibility-dialog/visibility-dialog';

type Tab = 'metadonnees' | 'texte' | 'historique';

const PDF_PREF = 'limtic_documents_pdf';

function toDraft(d: DocumentDto): DocumentMetadata {
  return {
    titre: d.titre ?? '', auteurs: splitAuthors(d.auteurs), annee: d.annee, doi: d.doi ?? '', langue: d.langue ?? 'INCONNUE',
    resumeFr: d.resumeFr ?? '', resumeEn: d.resumeEn ?? '', motsCles: splitKeywords(d.motsCles),
  };
}

/** Écran de vérification : formulaire à gauche, aperçu du PDF à droite. */
@Component({
  selector: 'app-document-review-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, Icon, ConfirmDialog, DocumentHistory, DocumentMenu, DocumentMetadataForm, DocumentStatus, ExtractedTextPanel,
    PdfViewer, VisibilityDialog,
  ],
  templateUrl: './document-review-page.html',
  styleUrls: ['./document-review-page.css', './document-review-layout.css'],
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class DocumentReviewPage implements LeaveGuarded {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly docs = inject(DocumentService);
  private readonly ops = inject(DocumentOps);
  private readonly toast = inject(ToastService);
  private readonly store = inject(AdminStore);

  protected readonly id = toSignal(this.route.paramMap.pipe(map(p => Number(p.get('id')))), { initialValue: NaN });

  protected readonly doc = signal<DocumentDto | null>(null);
  protected readonly loadError = signal<'missing' | 'error' | null>(null);
  protected readonly draft = signal<DocumentMetadata | null>(null);
  private readonly snapshot = signal('');

  protected readonly tab = signal<Tab>('metadonnees');
  protected readonly showPdf = signal(StorageHelper.get(PDF_PREF) !== 'non');
  protected readonly mobilePdf = signal(false);
  protected readonly pdfPage = signal(1);
  protected readonly term = signal('');

  protected readonly pages = signal<DocumentPage[] | null>(null);
  protected readonly pagesError = signal(false);
  protected readonly history = signal<DocumentHistorique[] | null>(null);
  protected readonly historyError = signal(false);

  protected readonly people = toSignal(inject(LabPeople).load(), { initialValue: [] as LabPerson[] });
  protected readonly publications = this.store.publications;

  protected readonly tried = signal(false);
  protected readonly busy = signal(false);
  protected readonly linkBusy = signal(false);
  protected readonly dialog = signal<'publish' | 'visibility' | 'retire' | 'leave' | null>(null);
  protected readonly justPublished = signal(false);
  private resolveLeave: ((ok: boolean) => void) | null = null;

  protected readonly title = computed(() => { const d = this.doc(); return d ? displayTitle(d) : ''; });
  protected readonly processing = computed(() => { const d = this.doc(); return !!d && isProcessing(d); });
  protected readonly readonly = computed(() => this.processing());
  protected readonly dirty = computed(() => !!this.draft() && JSON.stringify(this.draft()) !== this.snapshot());
  protected readonly saveAvailable = this.docs.metadataSaveAvailable;
  protected readonly reprocessAvailable = this.docs.reprocessAvailable;
  protected readonly failure = computed(() => { const d = this.doc(); return d?.statut === 'ECHEC' ? failureReason(d) : null; });
  protected readonly menu = computed(() => { const d = this.doc(); return d ? menuItemsFor(d, 'review') : []; });
  protected readonly visibility = computed(() => { const d = this.doc(); return d ? visibilitySummary(d) : ''; });
  protected readonly visibilityIcon = computed(() => { const d = this.doc(); return d ? visibilityIcon(d) : 'lock'; });

  /** Ce qui manque pour publier, tel qu'affiché dans le formulaire. */
  protected readonly missing = computed(() => { const v = this.draft(); return v ? missingFields(v) : []; });
  /** Sans enregistrement des corrections, la publication utilise les valeurs du serveur. */
  protected readonly serverMissing = computed(() => {
    const d = this.doc();
    return d && !this.saveAvailable ? missingFields(d) : [];
  });
  protected readonly canPublish = computed(() =>
    this.doc()?.statut === 'A_VERIFIER' && !this.missing().length && !this.serverMissing().length && !this.busy());
  protected readonly next = computed(() => {
    const id = this.id();
    return (this.docs.documents() ?? [])
      .filter(d => d.statut === 'A_VERIFIER' && d.id !== id)
      .sort((a, b) => (parseDate(a.dateCreation)?.getTime() ?? 0) - (parseDate(b.dateCreation)?.getTime() ?? 0))[0] ?? null;
  });

  constructor() {
    const q = this.route.snapshot.queryParamMap.get('onglet');
    if (q === 'texte' || q === 'historique') this.tab.set(q);

    this.route.paramMap.pipe(
      map(p => Number(p.get('id'))),
      switchMap(id => {
        this.reset();
        return this.docs.get(id).pipe(catchError(err => { this.loadError.set(err?.status === 404 ? 'missing' : 'error'); return of(null); }));
      }),
    ).subscribe(doc => {
      if (!doc) return;
      this.accept(doc);
      this.focusFragment();
    });

    if (this.docs.documents() === null) this.docs.refresh();
    const stop = inject(DocumentWatcher).watch();
    inject(DestroyRef).onDestroy(stop);

    effect(() => {
      const fresh = (this.docs.documents() ?? []).find(d => d.id === this.id());
      const current = untracked(this.doc);
      if (fresh && current && fresh.statut !== current.statut) untracked(() => this.refetch());
    });

    effect(() => {
      const tab = this.tab();
      const d = this.doc();
      if (!d) return;
      untracked(() => {
        if (tab === 'texte' && this.pages() === null && !this.pagesError() && !isProcessing(d)) this.loadPages();
        if (tab === 'historique' && this.history() === null && !this.historyError()) this.loadHistory();
      });
    });
  }

  // ── Guard ────────────────────────────────────────────────────────
  canLeave(): boolean | Promise<boolean> {
    if (!this.dirty() || this.busy()) return true;
    this.dialog.set('leave');
    return new Promise(resolve => (this.resolveLeave = resolve));
  }

  protected leave(ok: boolean): void {
    this.dialog.set(null);
    this.resolveLeave?.(ok);
    this.resolveLeave = null;
  }

  protected onBeforeUnload(e: BeforeUnloadEvent): void {
    if (this.dirty()) e.preventDefault();
  }

  // ── Écran ────────────────────────────────────────────────────────
  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    void this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParams: { onglet: tab === 'metadonnees' ? null : tab } });
  }

  protected onTabKey(e: KeyboardEvent): void {
    const order: Tab[] = ['metadonnees', 'texte', 'historique'];
    const i = order.indexOf(this.tab());
    const next = e.key === 'ArrowRight' ? order[(i + 1) % 3] : e.key === 'ArrowLeft' ? order[(i + 2) % 3] : null;
    if (!next) return;
    e.preventDefault();
    this.setTab(next);
    this.host.nativeElement.querySelector<HTMLElement>(`#tab-${next}`)?.focus();
  }

  protected togglePdf(on: boolean): void {
    this.showPdf.set(on);
    StorageHelper.set(PDF_PREF, on ? 'oui' : 'non');
  }

  protected showPage(n: number): void {
    this.pdfPage.set(n);
    if (!this.showPdf()) this.togglePdf(true);
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) this.mobilePdf.set(true);
  }

  protected setDraft(v: DocumentMetadata): void {
    this.draft.set(v);
  }

  protected loadPages(): void {
    this.pagesError.set(false);
    this.docs.pages(this.id()).subscribe({ next: p => this.pages.set(p), error: () => this.pagesError.set(true) });
  }

  protected loadHistory(): void {
    this.historyError.set(false);
    this.docs.history(this.id()).subscribe({ next: h => this.history.set(h), error: () => this.historyError.set(true) });
  }

  // ── Actions ──────────────────────────────────────────────────────
  protected saveDraft(): void {
    const v = this.draft();
    if (!v) return;
    if (!this.saveAvailable) {
      this.toast.info('Enregistrement des corrections bientôt disponible.');
      return;
    }
    this.busy.set(true);
    this.docs.saveMetadata(this.id(), v).subscribe({
      next: doc => { this.busy.set(false); this.accept(doc); this.toast.success('Corrections enregistrées.'); },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'Les corrections n’ont pas pu être enregistrées.')); },
    });
  }

  protected startPublish(): void {
    this.tried.set(true);
    if (this.canPublish()) this.dialog.set('publish');
  }

  protected onVisibility(choice: VisibilityChoice): void {
    const d = this.doc();
    if (!d) return;
    this.busy.set(true);
    if (this.dialog() === 'publish') {
      const save$ = this.saveAvailable && this.dirty() ? this.docs.saveMetadata(d.id, this.draft()!) : of(d);
      save$.pipe(switchMap(saved => this.ops.publish([saved], choice))).subscribe({
        next: r => this.after(r.done > 0 ? () => this.justPublished.set(true) : undefined),
        error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'Les corrections n’ont pas pu être enregistrées.')); },
      });
    } else {
      this.ops.setVisibility([d], choice).subscribe(() => this.after());
    }
  }

  protected confirmRetire(): void {
    const d = this.doc();
    if (!d) return;
    this.busy.set(true);
    this.ops.retire([d]).subscribe(() => this.after());
  }

  protected onMenu(key: string): void {
    const d = this.doc();
    if (!d) return;
    if (key === 'download') this.ops.download(d);
    else if (key === 'history') this.setTab('historique');
    else if (key === 'visibility') this.dialog.set('visibility');
    else if (key === 'retire') this.dialog.set('retire');
  }

  protected attach(publicationId: number): void {
    this.linkBusy.set(true);
    this.docs.attach(this.id(), publicationId).subscribe({
      next: () => { this.linkBusy.set(false); this.doc.update(d => (d ? { ...d, publicationId } : d)); this.history.set(null); this.toast.success('Document rattaché à la publication.'); },
      error: err => { this.linkBusy.set(false); this.toast.error(httpErrorMessage(err, 'Le rattachement a échoué.')); },
    });
  }

  protected detach(): void {
    this.linkBusy.set(true);
    this.docs.detach(this.id()).subscribe({
      next: () => { this.linkBusy.set(false); this.doc.update(d => (d ? { ...d, publicationId: null } : d)); this.history.set(null); this.toast.success('Publication détachée.'); },
      error: err => { this.linkBusy.set(false); this.toast.error(httpErrorMessage(err, 'Le détachement a échoué.')); },
    });
  }

  protected reprocess(): void {
    this.docs.reprocess(this.id()).subscribe({
      next: () => { this.toast.success('Traitement relancé.'); this.refetch(); },
      error: err => this.toast.error(httpErrorMessage(err, 'Le traitement n’a pas pu être relancé.')),
    });
  }

  /** Ouvre le champ manquant cité dans le bandeau « Pour publier, complétez ». */
  protected focusField(label: string): void {
    this.tried.set(true);
    this.setTab('metadonnees');
    const selector = label.includes('auteur') ? 'app-author-matcher [role="combobox"]' : label.includes('année') ? '#mf-annee' : '#mf-titre';
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), 0);
  }

  protected goNext(): void {
    const n = this.next();
    if (n) void this.router.navigate(['/admin/documents', n.id]);
  }

  private after(then?: () => void): void {
    this.busy.set(false);
    this.dialog.set(null);
    this.history.set(null);
    then?.();
    this.refetch();
  }

  private refetch(): void {
    this.docs.get(this.id()).pipe(catchError(() => of(null))).subscribe(doc => {
      if (!doc) return;
      const wasProcessing = this.processing();
      this.accept(doc, !this.dirty());
      if (wasProcessing && !isProcessing(doc)) this.pages.set(null);
      if (this.tab() === 'historique') this.loadHistory();
      if (this.tab() === 'texte' && this.pages() === null) this.loadPages();
    });
  }

  /** Nouvelle version du document ; le brouillon n'est remplacé que s'il n'a pas été modifié. */
  private accept(doc: DocumentDto, resetDraft = true): void {
    this.doc.set(doc);
    if (resetDraft || !this.draft()) {
      const draft = toDraft(doc);
      this.draft.set(draft);
      this.snapshot.set(JSON.stringify(draft));
    }
  }

  private reset(): void {
    this.doc.set(null);
    this.draft.set(null);
    this.loadError.set(null);
    this.pages.set(null);
    this.history.set(null);
    this.pagesError.set(false);
    this.historyError.set(false);
    this.tried.set(false);
    this.justPublished.set(false);
    this.pdfPage.set(1);
    this.term.set('');
  }

  private focusFragment(): void {
    if (this.route.snapshot.fragment !== 'publication-liee') return;
    this.tab.set('metadonnees');
    setTimeout(() => {
      const el = this.host.nativeElement.querySelector<HTMLElement>('#publication-liee');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el?.focus({ preventScroll: true });
    }, 150);
  }
}
