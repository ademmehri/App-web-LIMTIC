import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { ReportVersionDetail } from '../../../../models/report.model';
import { ReportService } from '../../../../services/report.service';
import { FileDropzone, formatSize } from '../../../ui/file-dropzone/file-dropzone';
import { FormatIcon } from '../format-icon/format-icon';

const MAX = 20 * 1024 * 1024;

/**
 * Dépôt du PDF signé par le directeur sur la version finale : zone de dépôt (PDF, 20 Mo au plus), barre de
 * progression annoncée, annulation ; une fois envoyé, il devient un fichier lié à la version finale.
 */
@Component({
  selector: 'app-signed-version-upload',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FileDropzone, FormatIcon],
  template: `
    <div class="up">
      <div class="up__head">
        <p class="up__title">Version signée</p>
        <button type="button" class="bo-btn bo-btn--icon bo-btn--ghost" (click)="closed.emit()" [disabled]="!!sending()" aria-label="Fermer le dépôt"><app-icon name="close" [size]="16" /></button>
      </div>
      @if (!sending()) {
        <app-file-dropzone [large]="true" icon="upload" label="Cliquez pour envoyer ou glissez le fichier ici" lead="Le PDF signé par le directeur"
                           hint="PDF uniquement · 20 Mo au plus" accept="application/pdf,.pdf" [types]="['application/pdf']" [extensions]="['.pdf']" [maxBytes]="max"
                           (files)="send($event[0])" />
      } @else {
        @let s = sending()!;
        <div class="file">
          <app-format-icon format="PDF" [size]="28" />
          <div class="file__text">
            <p class="file__name">{{ s.name }}</p>
            <p class="file__meta">{{ s.size }} · {{ s.progress < 100 ? 'Envoi…' : 'Enregistrement…' }}</p>
            <div class="track" role="progressbar" aria-label="Envoi de la version signée" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="s.progress">
              <span [class]="'track__fill w' + s.progress"></span>
            </div>
          </div>
          <span class="file__pct">{{ s.progress }} %</span>
          <button type="button" class="bo-btn bo-btn--icon bo-btn--ghost" (click)="cancel()" aria-label="Annuler l’envoi"><app-icon name="trash" [size]="16" /></button>
        </div>
      }
      <p class="visually-hidden" aria-live="polite">{{ sending() ? 'Envoi : ' + sending()!.progress + ' %' : '' }}</p>
    </div>
  `,
  styleUrls: ['../../report-bars.css'],
  styles: `
    :host { display: block; }
    .up { display: grid; gap: 10px; padding: 12px; border: 1px solid var(--bo-line); border-radius: 12px; background: var(--bo-bg); }
    .up__head { display: flex; align-items: center; justify-content: space-between; }
    .up__title { margin: 0; font-size: 13px; font-weight: 700; }
    .file { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 10px; padding: 12px; border: 1px solid var(--bo-line); border-radius: 12px; background: var(--limtic-white); }
    .file__name { overflow: hidden; margin: 0; font-size: 13px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
    .file__meta { margin: 2px 0 6px; color: var(--limtic-text-muted); font-size: 12px; }
    .file__pct { font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .track { height: 6px; overflow: hidden; border-radius: 3px; background: var(--bo-hover); }
    .track__fill { display: block; height: 100%; border-radius: 3px; background: var(--limtic-dark); transition: width 150ms; }
  `,
})
export class SignedVersionUpload {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private sub: Subscription | null = null;

  readonly version = input.required<ReportVersionDetail>();
  readonly uploaded = output<ReportVersionDetail>();
  readonly closed = output<void>();

  protected readonly max = MAX;
  protected readonly sending = signal<{ name: string; size: string; progress: number } | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.sub?.unsubscribe());
  }

  protected send(file: File | undefined): void {
    if (!file) return;
    this.sending.set({ name: file.name, size: formatSize(file.size), progress: 0 });
    this.sub = this.service.uploadSigned(this.version().id, file).subscribe({
      next: e => {
        if (e.kind === 'progress') this.sending.update(s => (s ? { ...s, progress: e.value } : s));
        else { this.sending.set(null); this.toast.success('Version signée déposée : elle est liée à la version finale.'); this.uploaded.emit(e.body); }
      },
      error: err => { this.sending.set(null); this.toast.error(httpErrorMessage(err, 'Le dépôt de la version signée a échoué.')); },
    });
  }

  protected cancel(): void {
    this.sub?.unsubscribe();
    this.sending.set(null);
  }
}
