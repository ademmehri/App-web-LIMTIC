import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService } from '../../../../shared/toast/toast.service';
import { ReportFile, ReportVersionDetail } from '../../../../models/report.model';
import { formatSize } from '../../../ui/file-dropzone/file-dropzone';
import { dateTime, shortDay } from '../../report-format';
import { FormatIcon } from '../format-icon/format-icon';
import { SignedVersionUpload } from '../signed-version-upload/signed-version-upload';

export type CardAction = 'preview' | 'history' | 'archive';

let seq = 0;

/**
 * Carte d'un fichier généré : format et nom, taille, date, auteur, nature, CIN, empreinte SHA-256, bouton
 * « Télécharger » et menu (aperçu, empreinte, historique, archivage). La version finale est mise en évidence ;
 * sa carte PDF porte le dépôt de la version signée.
 */
@Component({
  selector: 'app-version-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FormatIcon, SignedVersionUpload],
  templateUrl: './version-card.html',
  styleUrl: './version-card.css',
  host: { '(document:click)': 'menu.set(false)', '(document:keydown.escape)': 'menu.set(false)' },
})
export class VersionCard {
  private readonly toast = inject(ToastService);
  protected readonly uid = `vc-${++seq}`;

  readonly version = input.required<ReportVersionDetail>();
  readonly file = input.required<ReportFile>();
  /** Date de clôture de la campagne (version finale). */
  readonly closedOn = input<string | null>(null);
  /** Porte le dépôt de la version signée (carte PDF de la version finale). */
  readonly signedHost = input(false);
  readonly canManage = input(false);
  readonly busy = input(false);

  readonly download = output<ReportFile>();
  readonly action = output<{ key: CardAction; file: ReportFile }>();
  readonly versionChange = output<ReportVersionDetail>();
  readonly removeSigned = output<ReportVersionDetail>();

  protected readonly menu = signal(false);
  protected readonly uploading = signal(false);
  protected readonly final = computed(() => this.version().nature === 'FINALE');
  protected readonly size = computed(() => formatSize(this.file().taille));
  /** Coupure possible après chaque « _ » : le nom se replie sur des mots entiers. */
  protected readonly displayName = computed(() => this.file().nom.replace(/_/g, '_​'));
  protected readonly date = computed(() => dateTime(this.version().date));
  protected readonly hash = computed(() => `${this.file().sha256.slice(0, 8)}…${this.file().sha256.slice(-6)}`);
  protected readonly shortDay = shortDay;
  protected readonly formatSize = formatSize;

  protected toggleMenu(e: Event): void {
    e.stopPropagation();
    this.menu.set(!this.menu());
  }

  protected act(key: CardAction): void {
    this.menu.set(false);
    this.action.emit({ key, file: this.file() });
  }

  protected copyHash(): void {
    this.menu.set(false);
    const value = this.file().sha256;
    if (typeof navigator === 'undefined' || !navigator.clipboard) { this.toast.info(`Empreinte SHA-256 : ${value}`); return; }
    navigator.clipboard.writeText(value).then(() => this.toast.success('Empreinte SHA-256 copiée.'), () => this.toast.info(`Empreinte SHA-256 : ${value}`));
  }

  protected onUploaded(v: ReportVersionDetail): void {
    this.uploading.set(false);
    this.versionChange.emit(v);
  }
}
