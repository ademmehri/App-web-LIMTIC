import {
  ChangeDetectionStrategy, Component, ElementRef, PLATFORM_ID, effect, inject, input, output, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { sanitizeRichText } from '../../director/rich-text';

type Command = 'bold' | 'italic' | 'heading' | 'insertUnorderedList' | 'insertOrderedList' | 'createLink' | 'removeFormat';

/**
 * Éditeur de texte riche minimal (gras, italique, intertitres, listes, liens). Le HTML émis
 * est toujours nettoyé par liste blanche ; le serveur doit refaire ce nettoyage.
 */
@Component({
  selector: 'app-rich-text-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="editor">
      <div class="editor__bar" role="toolbar" aria-label="Mise en forme" [attr.aria-controls]="id()">
        @for (b of toolbar; track b.cmd) {
          <button type="button" class="editor__btn" [class.editor__btn--b]="b.cmd === 'bold'" [class.editor__btn--i]="b.cmd === 'italic'"
                  [attr.aria-label]="b.label" [title]="b.label" (mousedown)="$event.preventDefault()" (click)="exec(b.cmd)">{{ b.text }}</button>
        }
      </div>
      <div #area class="editor__area" contenteditable="true" role="textbox" aria-multiline="true" [id]="id()"
           [attr.aria-labelledby]="labelledBy()" (input)="sync()" (blur)="sync()" (paste)="onPaste($event)"></div>
    </div>
  `,
  styleUrl: './rich-text-editor.css',
})
export class RichTextEditor {
  readonly id = input.required<string>();
  readonly labelledBy = input.required<string>();
  /** Contenu initial ; appliqué à chaque changement de fiche, jamais pendant la frappe. */
  readonly value = input('');
  readonly changed = output<string>();

  private readonly area = viewChild.required<ElementRef<HTMLDivElement>>('area');
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private last = '';

  protected readonly toolbar: { cmd: Command; label: string; text: string }[] = [
    { cmd: 'bold', label: 'Gras', text: 'G' },
    { cmd: 'italic', label: 'Italique', text: 'I' },
    { cmd: 'heading', label: 'Intertitre', text: 'Titre' },
    { cmd: 'insertUnorderedList', label: 'Liste à puces', text: '•' },
    { cmd: 'insertOrderedList', label: 'Liste numérotée', text: '1.' },
    { cmd: 'createLink', label: 'Insérer un lien', text: 'Lien' },
    { cmd: 'removeFormat', label: 'Effacer la mise en forme', text: 'Effacer' },
  ];

  constructor() {
    effect(() => {
      const html = sanitizeRichText(this.value());
      const el = this.area().nativeElement;
      if (this.isBrowser && html !== this.last) {
        el.innerHTML = html;
        this.last = html;
      }
    });
  }

  protected exec(cmd: Command): void {
    if (!this.isBrowser) return;
    this.area().nativeElement.focus();
    if (cmd === 'createLink') {
      const url = prompt('Adresse du lien (https://…)');
      if (!url || !/^(https?:\/\/|mailto:)/i.test(url.trim())) return;
      document.execCommand('createLink', false, url.trim());
    } else if (cmd === 'heading') {
      const current = String(document.queryCommandValue('formatBlock')).toLowerCase();
      document.execCommand('formatBlock', false, current === 'h3' ? 'p' : 'h3');
    } else {
      document.execCommand(cmd);
    }
    this.sync();
  }

  protected sync(): void {
    this.last = sanitizeRichText(this.area().nativeElement.innerHTML);
    this.changed.emit(this.last);
  }

  /** Collage : texte brut uniquement. */
  protected onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') ?? '');
  }
}
