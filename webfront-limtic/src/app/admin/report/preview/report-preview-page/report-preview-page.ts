import { ChangeDetectionStrategy, Component, DestroyRef, PLATFORM_ID, computed, inject, signal, viewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, combineLatest, of, switchMap } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { Icon } from '../../../../shared/icon/icon';
import { ToastService } from '../../../../shared/toast/toast.service';
import {
  ReportCampaignDetail, ReportChecksDetail, ReportPreviewData, ReportProgress, ReportVersionDetail,
} from '../../../../models/report.model';
import { AuthService } from '../../../../services/auth-service';
import { ReportService } from '../../../../services/report.service';
import { LOADING, Loadable, toLoadable } from '../../../../researchers/loadable';
import { checkCounts } from '../../../../report/report-checks';
import { buildDocument } from '../../../../report/report-document';
import { canSeeCin } from '../../../../report/report-output';
import { SECTION_COUNT, isDone } from '../../../../report/report-sections';
import { AdminAccess } from '../../../core/admin-access.service';
import { ReportTabs } from '../../report-tabs/report-tabs';
import { ReportGeneration } from '../../report-generation.service';
import { dateTime, plural, shortDay } from '../../report-format';
import { GenerateDialog } from '../../files/generate-dialog/generate-dialog';
import { PageThumbnails } from '../page-thumbnails/page-thumbnails';
import { DocumentViewer } from '../document-viewer/document-viewer';
import { PrepStep, PreviewSidePanel } from '../preview-side-panel/preview-side-panel';

const dataOf = <T>(l: Loadable<T>): T | null => (l.status === 'ok' ? l.data : null);
const TIME = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const HOUR = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });

/**
 * « Aperçu » (/admin/rapport/:annee/apercu) : le rapport tel qu'il sera généré, page par page, avec les
 * miniatures, le document A4 et le panneau de préparation. Rendu seulement dans le navigateur.
 */
@Component({
  selector: 'app-report-preview-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ReportTabs, GenerateDialog, PageThumbnails, DocumentViewer, PreviewSidePanel],
  templateUrl: './report-preview-page.html',
  styleUrl: './report-preview-page.css',
})
export class ReportPreviewPage {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly access = inject(AdminAccess);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly gen = inject(ReportGeneration);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly viewer = viewChild(DocumentViewer);

  protected readonly me = (() => {
    const u = inject(AuthService).user();
    return u ? `${u.prenom} ${u.nom}`.trim() : '';
  })();
  protected readonly currentYear = new Date().getFullYear();
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly year = computed(() => {
    const y = Number(this.params().get('annee'));
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : this.currentYear;
  });
  protected readonly years = computed(() => [...new Set([this.currentYear, this.year(), this.currentYear - 1])].sort((a, b) => b - a));
  protected readonly canCin = computed(() => canSeeCin(this.access.role()));
  protected readonly pdfMode = environment.reportPreviewPdf;

  private readonly refresh = signal(0);
  protected readonly withCin = signal(false);
  protected readonly watermark = signal(true);
  protected readonly page = signal(1);
  protected readonly drawer = signal(false);
  protected readonly dialog = signal<{ final: boolean } | null>(null);
  protected readonly refreshing = signal(false);

  private readonly key = toObservable(computed(() => ({ y: this.year(), r: this.refresh(), d: this.gen.done() })));
  private readonly dataState = toSignal(this.key.pipe(switchMap(k => (this.browser ? this.service.previewData(k.y).pipe(toLoadable()) : EMPTY))),
    { initialValue: LOADING as Loadable<ReportPreviewData> });
  private readonly checksState = toSignal(this.key.pipe(switchMap(k => (this.browser ? this.service.checksDetail(k.y).pipe(toLoadable()) : EMPTY))),
    { initialValue: LOADING as Loadable<ReportChecksDetail> });
  private readonly progressState = toSignal(this.key.pipe(switchMap(k => (this.browser ? this.service.progress(k.y, '').pipe(toLoadable()) : EMPTY))),
    { initialValue: LOADING as Loadable<ReportProgress> });
  private readonly versionsState = toSignal(this.key.pipe(switchMap(k => (this.browser ? this.service.versionDetails(k.y, this.me, this.canCin()).pipe(toLoadable()) : EMPTY))),
    { initialValue: LOADING as Loadable<ReportVersionDetail[]> });
  private readonly campaignState = toSignal(toObservable(this.year).pipe(switchMap(y => (this.browser ? this.service.campaign(y).pipe(toLoadable()) : EMPTY))),
    { initialValue: LOADING as Loadable<ReportCampaignDetail> });
  private readonly pdfState = toSignal(combineLatest([this.key, toObservable(this.withCin)]).pipe(switchMap(([k, cin]) =>
    this.browser && this.pdfMode ? this.service.previewPdf(k.y, cin).pipe(toLoadable()) : of(LOADING as Loadable<Blob>))),
    { initialValue: LOADING as Loadable<Blob> });

  protected readonly data = computed(() => dataOf(this.dataState()));
  protected readonly error = computed(() => this.dataState().status === 'error');
  protected readonly pages = computed(() => (this.data() ? buildDocument(this.data()!) : []));
  protected readonly campaign = computed(() => dataOf(this.campaignState()));
  protected readonly versions = computed(() => dataOf(this.versionsState()));
  protected readonly checks = computed(() => dataOf(this.checksState())?.resultats ?? null);
  protected readonly blocking = computed(() => (this.checks() ? checkCounts(this.checks()!).bloquants : null));
  protected readonly finalVersion = computed(() => this.versions()?.find(v => v.nature === 'FINALE') ?? null);
  protected readonly isFinal = computed(() => !!this.finalVersion() && this.campaign()?.statut === 'CLOTUREE');
  protected readonly nextNumber = computed(() => Math.max(0, ...(this.versions() ?? []).map(v => v.numero)) + 1);
  protected readonly updated = computed(() => {
    const d = this.data()?.miseAJour;
    if (!d) return null;
    const date = new Date(d);
    return `${TIME.format(date)} à ${HOUR.format(date).replace(':', 'h')}`;
  });

  protected readonly finalReason = computed(() => {
    const s = this.campaign()?.statut;
    const b = this.blocking();
    if (b === null) return 'Contrôles en cours de chargement';
    if (b > 0) return `${plural(b, 'contrôle bloquant', 'contrôles bloquants')} à corriger avant la version finale`;
    if (s !== 'REVUE' && s !== 'CLOTUREE') return 'Possible quand la campagne est en revue ou clôturée';
    return null;
  });

  protected readonly currentPage = computed(() => this.pages().find(p => p.numero === this.page()) ?? null);
  protected readonly pageChecks = computed(() => {
    const c = this.checks();
    const p = this.currentPage();
    if (!c || !p) return null;
    return c.filter(r => r.etat === 'ECHEC' && p.sections.includes(r.section)).sort((a, b) => (a.niveau === b.niveau ? 0 : a.niveau === 'BLOQUANT' ? -1 : 1));
  });

  protected readonly steps = computed<PrepStep[] | null>(() => {
    const progress = dataOf(this.progressState());
    const y = this.year();
    if (!progress || this.blocking() === null || !this.versions()) return null;
    const done = progress.sections.filter(isDone).length;
    const b = this.blocking()!;
    const final = this.finalVersion();
    return [
      { key: 'donnees', label: 'Données validées', detail: `${done} / ${SECTION_COUNT} rubriques complètes ou « Néant »`, done: done === SECTION_COUNT, link: ['/admin/rapport', y, 'formulaires'], linkLabel: 'Voir les rubriques' },
      { key: 'controles', label: 'Contrôles', detail: b ? `${plural(b, 'bloquant', 'bloquants')} à corriger` : '0 bloquant', done: b === 0, link: ['/admin/rapport', y, 'controles'], linkLabel: 'Voir les contrôles' },
      {
        key: 'signature', label: 'Signature du directeur',
        detail: final?.signe ? `Version signée déposée (version finale du ${shortDay(final.date)})` : final ? 'Version finale générée : signature à déposer' : 'À préparer après la version finale',
        done: !!final?.signe, link: ['/admin/rapport', y, 'rapports'], linkLabel: 'Ouvrir les rapports',
      },
    ];
  });

  protected readonly pdfUrl = computed<SafeResourceUrl | null>(() => {
    const s = this.pdfState();
    return s.status === 'ok' ? this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl(s.data)) : null;
  });
  private lastUrl: string | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lastUrl && URL.revokeObjectURL(this.lastUrl));
  }

  protected changeYear(e: Event): void {
    this.router.navigate(['/admin/rapport', (e.target as HTMLSelectElement).value, 'apercu']);
  }

  protected goTo(n: number): void {
    this.viewer()?.goTo(n);
    this.drawer.set(false);
  }

  protected reload(): void {
    this.refreshing.set(true);
    this.refresh.update(n => n + 1);
    setTimeout(() => { this.refreshing.set(false); this.toast.success('Aperçu actualisé avec les dernières données validées.'); }, 500);
  }

  protected generate(final: boolean): void {
    if (!this.service.available) return;
    this.dialog.set({ final });
  }

  private objectUrl(b: Blob): string {
    if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
    this.lastUrl = URL.createObjectURL(b);
    return this.lastUrl;
  }

  protected readonly dateTime = dateTime;
}
