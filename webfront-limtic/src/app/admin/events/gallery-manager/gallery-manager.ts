import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { FileDropzone } from '../../ui/file-dropzone/file-dropzone';

export interface PhotoDraft {
  key: number;
  id: number | null;
  /** URL existante ou aperçu local (blob:). */
  url: string;
  file: File | null;
  titre: string;
  legende: string;
  alt: string;
}

let nextKey = 1;

export function photoKey(): number {
  return nextKey++;
}

/**
 * Galerie : envoi multiple (glisser-déposer), légende et texte alternatif par photo,
 * ordre par glisser-déposer ou flèches (Alt + ← / →), photo de couverture.
 */
@Component({
  selector: 'app-gallery-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FileDropzone],
  templateUrl: './gallery-manager.html',
  styleUrl: './gallery-manager.css',
})
export class GalleryManager {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly photos = input.required<PhotoDraft[]>();
  readonly cover = input<string | null>(null);
  readonly submitted = input(false);
  readonly photosChange = output<PhotoDraft[]>();
  readonly coverChange = output<string | null>();

  protected readonly drag = signal<number | null>(null);
  protected readonly announce = signal('');

  protected add(files: File[]): void {
    const added = files.map<PhotoDraft>(file => ({
      key: photoKey(), id: null, file, url: URL.createObjectURL(file), titre: '', legende: '', alt: '',
    }));
    this.photosChange.emit([...this.photos(), ...added]);
    this.announce.set(`${added.length} photo${added.length > 1 ? 's' : ''} ajoutée${added.length > 1 ? 's' : ''}. Pensez au texte alternatif.`);
  }

  protected update(i: number, patch: Partial<PhotoDraft>): void {
    this.photosChange.emit(this.photos().map((p, j) => (j === i ? { ...p, ...patch } : p)));
  }

  protected remove(i: number): void {
    const p = this.photos()[i];
    if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
    if (this.cover() === p.url) this.coverChange.emit(null);
    this.photosChange.emit(this.photos().filter((_, j) => j !== i));
    this.announce.set('Photo retirée.');
  }

  protected move(i: number, delta: number, refocus = true): void {
    const list = [...this.photos()];
    const j = i + delta;
    if (j < 0 || j >= list.length) return;
    const [p] = list.splice(i, 1);
    list.splice(j, 0, p);
    this.photosChange.emit(list);
    this.announce.set(`Photo déplacée en position ${j + 1} sur ${list.length}.`);
    if (refocus) queueMicrotask(() => this.host.nativeElement.querySelectorAll<HTMLElement>('.photo')[j]?.focus());
  }

  protected onKey(e: KeyboardEvent, i: number): void {
    if (!e.altKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); this.move(i, -1); }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); this.move(i, 1); }
  }

  protected onDrop(i: number, e: DragEvent): void {
    e.preventDefault();
    const from = this.drag();
    this.drag.set(null);
    if (from !== null && from !== i) this.move(from, i - from, false);
  }
}
