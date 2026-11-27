import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { DocumentService } from '../../../services/document.service';
import { Icon } from '../../../shared/icon/icon';
import { DocumentWatcher } from '../document-watcher.service';
import { UploadQueue } from '../upload-queue/upload-queue';
import { MAX_FILES, UploadStore } from '../upload-queue/upload-store.service';

/** « Téléverser des documents » : grande zone de dépôt et file d'envoi. */
@Component({
  selector: 'app-documents-upload-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, UploadQueue],
  templateUrl: './documents-upload-page.html',
  styleUrl: './documents-upload-page.css',
})
export class DocumentsUploadPage {
  private readonly store = inject(UploadStore);
  private readonly documents = inject(DocumentService);
  protected readonly maxFiles = MAX_FILES;
  protected readonly over = signal(false);
  private depth = 0;

  constructor() {
    if (this.documents.documents() === null) this.documents.refresh();
    const stop = inject(DocumentWatcher).watch();
    inject(DestroyRef).onDestroy(stop);
  }

  protected onDragEnter(e: DragEvent): void {
    e.preventDefault();
    this.depth++;
    this.over.set(true);
  }

  protected onDragOver(e: DragEvent): void {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  }

  protected onDragLeave(): void {
    this.depth = Math.max(0, this.depth - 1);
    if (!this.depth) this.over.set(false);
  }

  protected onDrop(e: DragEvent): void {
    e.preventDefault();
    this.depth = 0;
    this.over.set(false);
    void this.store.add([...(e.dataTransfer?.files ?? [])]);
  }

  protected pick(input: HTMLInputElement): void {
    void this.store.add([...(input.files ?? [])]);
    input.value = '';
  }
}
