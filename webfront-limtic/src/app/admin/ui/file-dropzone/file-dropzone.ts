import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { Icon, IconName } from '../../../shared/icon/icon';

let seq = 0;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

/**
 * Zone de dépôt (glisser-déposer ou clic). Vérifie le type et la taille ;
 * émet les fichiers acceptés, annonce les refus (`aria-live`).
 */
@Component({
  selector: 'app-file-dropzone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <label class="zone" [class.is-over]="over()" [class.is-compact]="compact()" [class.is-large]="large()"
           (dragenter)="onDrag($event, true)" (dragover)="onDrag($event, true)" (dragleave)="onDrag($event, false)" (drop)="onDrop($event)">
      <span class="zone__icon"><app-icon [name]="icon()" [size]="22" /></span>
      <span class="zone__text">
        <strong>{{ label() }}</strong>
        @if (lead()) {
          <span>{{ lead() }}</span>
          @if (hint()) { <span class="zone__hint">{{ hint() }}</span> }
        } @else {
          <span>ou <span class="zone__link">parcourir</span> · {{ hint() }}</span>
        }
      </span>
      <input #input type="file" class="visually-hidden" [id]="inputId" [accept]="accept()" [multiple]="multiple()"
             (change)="pick(input)" />
    </label>
    <p class="errors" aria-live="polite">
      @for (e of errors(); track $index) { <span>{{ e }}</span> }
    </p>
  `,
  styleUrl: './file-dropzone.css',
})
export class FileDropzone {
  protected readonly inputId = `fd-${++seq}`;

  readonly accept = input('');
  /** Types MIME acceptés (préfixes possibles : « image/ »). Vide : tout type. */
  readonly types = input<string[]>([]);
  readonly maxBytes = input(20 * 1024 * 1024);
  readonly multiple = input(false);
  readonly label = input('Déposez un fichier ici');
  readonly hint = input('');
  readonly icon = input<IconName>('upload');
  readonly compact = input(false);
  /** Zone haute, contenu centré (dépôt principal d'un écran). */
  readonly large = input(false);
  /** Seconde ligne à la place de « ou parcourir · {hint} » ; `hint` passe alors en dessous. */
  readonly lead = input<string | null>(null);
  /** Extensions acceptées (« .csv »), vérifiées sur le nom : le type MIME d'un CSV varie selon le système. */
  readonly extensions = input<string[]>([]);

  readonly files = output<File[]>();

  protected readonly over = signal(false);
  protected readonly errors = signal<string[]>([]);

  protected onDrag(e: DragEvent, over: boolean): void {
    e.preventDefault();
    this.over.set(over);
  }

  protected onDrop(e: DragEvent): void {
    e.preventDefault();
    this.over.set(false);
    this.take([...(e.dataTransfer?.files ?? [])]);
  }

  protected pick(input: HTMLInputElement): void {
    this.take([...(input.files ?? [])]);
    input.value = '';
  }

  private take(list: File[]): void {
    const files = this.multiple() ? list : list.slice(0, 1);
    const errors: string[] = [];
    const ok = files.filter(f => {
      const types = this.types();
      if (types.length && !types.some(t => (t.endsWith('/') ? f.type.startsWith(t) : f.type === t))) {
        errors.push(`${f.name} : format non accepté.`);
        return false;
      }
      const ext = this.extensions();
      if (ext.length && !ext.some(e => f.name.toLowerCase().endsWith(e))) {
        errors.push(`${f.name} : format non accepté. Formats acceptés : ${ext.join(', ')}.`);
        return false;
      }
      if (f.size > this.maxBytes()) {
        errors.push(`${f.name} : ${formatSize(f.size)}, au-delà de la limite de ${formatSize(this.maxBytes())}.`);
        return false;
      }
      return true;
    });
    this.errors.set(errors);
    if (ok.length) this.files.emit(ok);
  }
}
