import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, model, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { FileDropzone, formatSize } from '../../ui/file-dropzone/file-dropzone';

/** Image en cours d'édition : adresse affichée, fichier à envoyer, ou suppression demandée. */
export interface FileDraft {
  url: string | null;
  file: File | null;
  removed: boolean;
}

export const draftOf = (url: string | null): FileDraft => ({ url, file: null, removed: false });
export const draftChanged = (d: FileDraft) => !!d.file || d.removed;

let seq = 0;

/**
 * Logo, favicon ou image de partage : aperçu sur le fond prévu, dépôt d'un fichier,
 * « Remplacer » et « Supprimer ». Rien n'est envoyé avant « Enregistrer ».
 */
@Component({
  selector: 'app-logo-uploader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FileDropzone],
  templateUrl: './logo-uploader.html',
  styleUrl: './logo-uploader.css',
})
export class LogoUploader {
  protected readonly id = `lu-${++seq}`;
  private readonly blobs = new Set<string>();

  readonly draft = model.required<FileDraft>();
  readonly label = input.required<string>();
  readonly hint = input('SVG ou PNG, 2 Mo maximum');
  /** Types MIME ; vide : seul le nom (extension) est vérifié, le type d'un .ico variant selon le système. */
  readonly types = input<string[]>([]);
  readonly extensions = input<string[]>(['.svg', '.png']);
  readonly maxBytes = input(2 * 1024 * 1024);
  /** Forme de l'aperçu. */
  readonly shape = input<'logo' | 'square' | 'wide'>('logo');
  readonly surface = input<'light' | 'dark'>('light');
  /** Image affichée tant qu'aucune n'est envoyée (logo actuel du site) : remplaçable, pas supprimable. */
  readonly fallback = input<string | null>(null);

  protected readonly error = signal('');
  protected readonly size = formatSize;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.blobs.forEach(u => URL.revokeObjectURL(u)));
  }

  protected take(files: File[]): void {
    const file = files[0];
    if (!file) return;
    this.error.set('');
    const url = URL.createObjectURL(file);
    this.blobs.add(url);
    this.draft.set({ url, file, removed: false });
  }

  protected pick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const okType = this.extensions().some(e => file.name.toLowerCase().endsWith(e));
    if (!okType) { this.error.set(`${file.name} : format non accepté (${this.hint()}).`); return; }
    if (file.size > this.maxBytes()) { this.error.set(`${file.name} : ${formatSize(file.size)}, au-delà de la limite de ${formatSize(this.maxBytes())}.`); return; }
    this.take([file]);
  }

  protected remove(): void {
    this.error.set('');
    this.draft.set({ url: null, file: null, removed: true });
  }
}
