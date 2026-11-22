import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { combineLatest, switchMap } from 'rxjs';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { DownloadEvent, ReportCampaignDetail, ReportChecks, ReportFile, ReportVersionDetail } from '../../../../models/report.model';
import { AuthService } from '../../../../services/auth-service';
import { ReportService, ReportUnavailableError } from '../../../../services/report.service';
import { LOADING, Loadable, toLoadable } from '../../../../researchers/loadable';
import { FORMAT_META, canSeeCin } from '../../../../report/report-output';
import { AdminAccess } from '../../../core/admin-access.service';
import { DataTable } from '../../../ui/data-table/data-table';
import { DtAction, DtColumn } from '../../../ui/data-table/data-table.types';
import { DtCell } from '../../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../../ui/side-panel/side-panel';
import { formatSize } from '../../../ui/file-dropzone/file-dropzone';
import { ReportTabs } from '../../report-tabs/report-tabs';
import { ReportScreenHead } from '../../report-screen-head/report-screen-head';
import { ReportGeneration } from '../../report-generation.service';
import { dateTime, num, plural, shortDay } from '../../report-format';
import { CardAction, VersionCard } from '../version-card/version-card';
import { GenerateDialog } from '../generate-dialog/generate-dialog';
import { FormatIcon } from '../format-icon/format-icon';

type Tab = 'toutes' | 'finales' | 'provisoires' | 'miens';
const TABS: { key: Tab; label: string }[] = [
  { key: 'toutes', label: 'Toutes les versions' },
  { key: 'finales', label: 'Finales' },
  { key: 'provisoires', label: 'Provisoires' },
  { key: 'miens', label: 'Mes téléchargements' },
];

export interface FileItem {
  key: string;
  version: ReportVersionDetail;
  file: ReportFile;
  signedHost: boolean;
}

const dataOf = <T>(l: Loadable<T>): T | null => (l.status === 'ok' ? l.data : null);

/**
 * « Rapports » (/admin/rapport/:annee/rapports) : génération (fenêtre avec progression), versions et fichiers en
 * cartes ou en tableau, téléchargement par lien signé, historique, dépôt de la version signée.
 */
@Component({
  selector: 'app-report-files-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ReportTabs, ReportScreenHead, VersionCard, GenerateDialog, DataTable, DtCell, SidePanel, FormatIcon],
  templateUrl: './report-files-page.html',
  styleUrl: './report-files-page.css',
})
export class ReportFilesPage {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly access = inject(AdminAccess);
  private readonly gen = inject(ReportGeneration);

  protected readonly me = (() => {
    const u = inject(AuthService).user();
    return u ? `${u.prenom} ${u.nom}`.trim() : '';
  })();
  protected readonly currentYear = new Date().getFullYear();
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly year = computed(() => {
    const y = Number(this.params().get('annee'));
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : this.currentYear;
  });
  protected readonly years = computed(() => [...new Set([this.currentYear, this.year(), this.currentYear - 1])].sort((a, b) => b - a));
  protected readonly canCin = computed(() => canSeeCin(this.access.role()));
  protected readonly canManage = this.access.isStaff;
  protected readonly available = this.service.available;

  private readonly refresh = signal(0);
  private readonly versionsState = toSignal(
    combineLatest([toObservable(this.year), toObservable(this.refresh), toObservable(this.gen.done), toObservable(this.canCin)]).pipe(
      switchMap(([y, , , cin]) => this.service.versionDetails(y, this.me, cin).pipe(toLoadable())),
    ), { initialValue: LOADING as Loadable<ReportVersionDetail[]> });
  private readonly campaignState = toSignal(toObservable(this.year).pipe(switchMap(y => this.service.campaign(y).pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<ReportCampaignDetail> });
  private readonly checksState = toSignal(combineLatest([toObservable(this.year), toObservable(this.refresh)]).pipe(switchMap(([y]) => this.service.checks(y).pipe(toLoadable()))),
    { initialValue: LOADING as Loadable<ReportChecks> });

  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('toutes');
  protected readonly view = signal<'cartes' | 'tableau'>('cartes');
  protected readonly busy = signal(false);
  protected readonly dialog = signal<{ final: boolean } | null>(null);
  protected readonly history = signal<{ file: ReportFile; events: DownloadEvent[] | null } | null>(null);

  protected readonly versions = computed(() => dataOf(this.versionsState()));
  protected readonly error = computed(() => this.versionsState().status === 'error');
  protected readonly campaign = computed(() => dataOf(this.campaignState()));
  protected readonly blocking = computed(() => dataOf(this.checksState())?.bloquants ?? null);
  protected readonly nextNumber = computed(() => Math.max(0, ...(this.versions() ?? []).map(v => v.numero)) + 1);

  protected readonly items = computed<FileItem[] | null>(() => {
    const list = this.versions();
    if (!list) return null;
    return list.filter(v => this.canCin() || !v.avecCin).flatMap(v => {
      const host = v.nature === 'FINALE' ? (v.fichiers.find(f => f.format === 'PDF') ?? v.fichiers[0]) : null;
      return v.fichiers.map(f => ({ key: `${v.id}-${f.id}`, version: v, file: f, signedHost: f === host }));
    });
  });
  protected readonly shown = computed(() => {
    const t = this.tab();
    return (this.items() ?? []).filter(i =>
      t === 'finales' ? i.version.nature === 'FINALE'
        : t === 'provisoires' ? i.version.nature === 'PROVISOIRE'
          : t === 'miens' ? i.file.telechargeParMoi || !!i.version.signe?.telechargeParMoi && i.signedHost
            : true);
  });
  protected readonly counts = computed(() => {
    const all = this.items() ?? [];
    return {
      toutes: all.length, finales: all.filter(i => i.version.nature === 'FINALE').length,
      provisoires: all.filter(i => i.version.nature === 'PROVISOIRE').length, miens: all.filter(i => i.file.telechargeParMoi).length,
    } as Record<Tab, number>;
  });

  protected readonly tiles = computed(() => {
    const v = this.versions();
    if (!v) return null;
    const last = v[0] ?? null;
    const final = v.find(x => x.nature === 'FINALE') ?? null;
    const downloads = v.reduce((n, x) => n + x.fichiers.reduce((m, f) => m + f.telechargements, 0) + (x.signe?.telechargements ?? 0), 0);
    return [
      { key: 'versions', icon: 'layers' as const, label: 'Versions générées', value: num(v.length), hint: plural(v.reduce((n, x) => n + x.fichiers.length, 0), 'fichier', 'fichiers'), tone: 'neutral' },
      { key: 'dl', icon: 'download' as const, label: 'Téléchargements', value: num(downloads), hint: 'Tous fichiers confondus', tone: 'neutral' },
      { key: 'last', icon: 'clock' as const, label: 'Dernière génération', value: last ? shortDay(last.date) : 'Aucune', hint: last ? `Par ${last.auteur}` : 'Générez une première version', tone: 'neutral' },
      { key: 'final', icon: 'lock' as const, label: 'Version finale', value: final ? 'Oui' : 'Non', hint: final ? `Générée le ${shortDay(final.date)}${final.signe ? ', signée' : ''}` : 'Après la revue, sans contrôle bloquant', tone: final ? 'ok' : 'neutral' },
    ];
  });

  protected readonly columns: DtColumn<FileItem>[] = [
    { key: 'nom', label: 'Fichier', value: i => i.file.nom, primary: true, width: 'lg' },
    { key: 'format', label: 'Format', value: i => FORMAT_META[i.file.format].label, width: 'xs' },
    { key: 'nature', label: 'Nature', value: i => (i.version.nature === 'FINALE' ? 'Finale' : 'Provisoire'), width: 'sm' },
    { key: 'cin', label: 'CIN', value: i => (i.version.avecCin ? 'Avec CIN' : 'Sans CIN'), width: 'sm' },
    { key: 'taille', label: 'Taille', value: i => i.file.taille, align: 'end', width: 'xs' },
    { key: 'date', label: 'Générée le', value: i => i.version.date, width: 'sm' },
    { key: 'auteur', label: 'Auteur', value: i => i.version.auteur, width: 'md' },
    { key: 'telechargements', label: 'Téléchargements', value: i => i.file.telechargements, align: 'end', width: 'xs' },
    { key: 'sha', label: 'SHA-256', value: i => i.file.sha256, visible: false, width: 'md' },
  ];
  protected readonly rowKey = (i: FileItem) => i.key;
  protected readonly rowLabel = (i: FileItem) => i.file.nom;
  protected readonly primary = () => ({ key: 'download', label: 'Télécharger', emphasis: true });
  protected readonly actions = computed<DtAction<FileItem>[]>(() => [
    { key: 'preview', label: 'Aperçu', icon: 'eye' },
    ...(this.canManage() ? [{ key: 'history', label: 'Historique des téléchargements', icon: 'history' as const }] : []),
    ...(this.canManage() ? [{ key: 'archive', label: 'Archiver', icon: 'archive' as const, when: (i: FileItem) => i.version.nature !== 'FINALE' && !i.version.archivee }] : []),
  ]);
  protected readonly formatSize = formatSize;
  protected readonly dateTime = dateTime;

  constructor() {
    effect(() => {
      const g = this.query().get('generer');
      if (!g) return;
      untracked(() => {
        this.openGenerate(g === 'finale');
        this.router.navigate([], { relativeTo: this.route, queryParams: { generer: null }, queryParamsHandling: 'merge', replaceUrl: true });
      });
    });
  }

  protected changeYear(y: number): void {
    this.router.navigate(['/admin/rapport', y, 'rapports']);
  }

  protected openGenerate(final = false): void {
    if (!this.available) return;
    this.dialog.set({ final });
  }

  protected onTabKey(e: KeyboardEvent, i: number): void {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const t = TABS[(next + TABS.length) % TABS.length];
    this.tab.set(t.key);
    document.getElementById(`ftab-${t.key}`)?.focus();
  }

  // ── Téléchargement par lien signé ──────────────────────────────────
  protected download(file: ReportFile): void {
    this.busy.set(true);
    this.service.downloadLink(file.id, this.me, this.canCin()).subscribe({
      next: link => {
        this.busy.set(false);
        if (link.url && typeof document !== 'undefined') {
          const a = document.createElement('a');
          a.href = link.url;
          a.download = file.nom;
          a.rel = 'noopener';
          a.click();
        } else {
          this.toast.info(`${file.nom} : téléchargement enregistré. Jeu de données fictif, aucun fichier réel n’est produit.`);
        }
        this.refresh.update(n => n + 1);
      },
      error: err => {
        this.busy.set(false);
        const status = (err as { status?: number })?.status;
        this.toast.error(status === 403 ? 'Vous n’avez pas accès à cette version.'
          : err instanceof ReportUnavailableError ? 'Téléchargement indisponible : le serveur de génération n’est pas encore prêt.'
          : httpErrorMessage(err, 'Le téléchargement a échoué.'));
      },
    });
  }

  protected downloadAll(ids: number[]): void {
    const files = (this.items() ?? []).map(i => i.file).filter(f => ids.includes(f.id));
    if (!files.length) { this.toast.info('Les fichiers seront listés dès l’actualisation de la page.'); return; }
    files.forEach(f => this.download(f));
  }

  protected onAction(e: { key: CardAction | string; file: ReportFile }): void {
    const item = (this.items() ?? []).find(i => i.file.id === e.file.id);
    switch (e.key) {
      case 'download': this.download(e.file); return;
      case 'preview': this.router.navigate(['/admin/rapport', this.year(), 'apercu']); return;
      case 'history': return this.openHistory(e.file);
      case 'archive':
        if (!item) return;
        this.service.archive(item.version.id).subscribe({
          next: () => { this.toast.success(`Version v${item.version.numero} archivée.`); this.refresh.update(n => n + 1); },
          error: err => this.toast.error(err instanceof Error && err.message === 'finale' ? 'La version finale ne peut pas être archivée.' : httpErrorMessage(err, 'L’archivage a échoué.')),
        });
    }
  }

  protected onTableAction(e: { key: string; row: FileItem }): void {
    this.onAction({ key: e.key, file: e.row.file });
  }

  private openHistory(file: ReportFile): void {
    this.history.set({ file, events: null });
    this.service.downloads(file.id).subscribe({
      next: events => this.history.set({ file, events }),
      error: err => { this.history.set(null); this.toast.error(httpErrorMessage(err, 'L’historique n’a pas pu être chargé.')); },
    });
  }

  protected removeSigned(v: ReportVersionDetail): void {
    this.service.removeSigned(v.id).subscribe({
      next: () => { this.toast.success('Version signée retirée.'); this.refresh.update(n => n + 1); },
      error: err => this.toast.error(httpErrorMessage(err, 'La version signée n’a pas pu être retirée.')),
    });
  }

  protected reload(): void {
    this.refresh.update(n => n + 1);
  }
}
