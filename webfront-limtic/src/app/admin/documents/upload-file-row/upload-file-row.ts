import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';
import { formatSize } from '../../ui/file-dropzone/file-dropzone';
import { UploadItem } from '../upload-queue/upload-store.service';

/** Ligne d'un fichier dans la file d'envoi. */
@Component({
  selector: 'app-upload-file-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './upload-file-row.html',
  styleUrl: './upload-file-row.css',
})
export class UploadFileRow {
  readonly item = input.required<UploadItem>();

  readonly retry = output<void>();
  readonly remove = output<void>();

  protected readonly size = computed(() => formatSize(this.item().file.size));
  protected readonly tone = computed(() => {
    const i = this.item();
    if (i.state === 'done') return i.doc?.statut === 'ECHEC' ? 'error' : 'done';
    if (i.state === 'invalid' || i.state === 'error') return 'error';
    if (i.state === 'canceled') return 'muted';
    return 'active';
  });
  protected readonly status = computed(() => {
    const i = this.item();
    switch (i.state) {
      case 'queued': return 'En attente';
      case 'uploading': return 'Envoi en cours';
      case 'done': {
        const s = i.doc?.statut;
        if (s === 'A_VERIFIER') return 'Envoyé : prêt à vérifier';
        if (s === 'ECHEC') return 'Envoyé : l’extraction a échoué';
        if (s === 'PUBLIE' || s === 'RETIRE') return 'Envoyé';
        return 'Envoyé : extraction en cours';
      }
      default: return i.error ?? 'Échec';
    }
  });
  protected readonly percent = computed(() => {
    const i = this.item();
    return i.state === 'done' ? 100 : i.state === 'error' || i.state === 'invalid' ? 100 : i.progress;
  });
}
