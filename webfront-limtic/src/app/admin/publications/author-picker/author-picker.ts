import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';

import { PublicationAuthor } from '../../../models/publication-draft.model';
import { Icon } from '../../../shared/icon/icon';
import { Avatar } from '../../ui/avatar/avatar';
import { PersonPicker, PickOption } from '../../ui/person-picker/person-picker';

let seq = 0;

/**
 * Auteurs d'une publication, dans l'ordre de signature : internes (chercheurs et doctorants
 * du LIMTIC) ou externes. Réordonnables par glisser-déposer, boutons ou Alt + flèches.
 */
@Component({
  selector: 'app-author-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, PersonPicker],
  templateUrl: './author-picker.html',
  styleUrls: ['./author-picker.css'],
})
export class AuthorPicker {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly id = `ap-${++seq}`;

  readonly authors = input.required<PublicationAuthor[]>();
  readonly people = input.required<PickOption[]>();
  readonly invalid = input(false);
  readonly describedBy = input<string | null>(null);

  readonly authorsChange = output<PublicationAuthor[]>();

  protected readonly external = signal(false);
  protected readonly ext = signal({ prenom: '', nom: '', etablissement: '' });
  protected readonly extError = signal<string | null>(null);
  protected readonly announce = signal('');
  protected readonly dragIndex = signal<number | null>(null);
  protected readonly overIndex = signal<number | null>(null);

  protected readonly available = computed(() => {
    const taken = new Set(this.authors().map(a => a.ref));
    return this.people().filter(p => !taken.has(p.key));
  });

  protected name(a: PublicationAuthor): string {
    return `${a.prenom} ${a.nom}`.trim();
  }

  protected addInternal(keys: string[]): void {
    const p = this.people().find(x => x.key === keys[0]);
    if (!p) return;
    const [prenom, ...rest] = p.name.split(' ');
    this.emit([...this.authors(), {
      key: `i-${p.key}`, interne: true, ref: p.key, kind: p.kind ?? 'chercheur', prenom, nom: rest.join(' '),
      etablissement: 'LIMTIC', photoUrl: p.photo ?? null,
    }], `${p.name} ajouté en position ${this.authors().length + 1}.`);
  }

  protected setExt(field: 'prenom' | 'nom' | 'etablissement', value: string): void {
    this.ext.update(e => ({ ...e, [field]: value }));
  }

  protected addExternal(): void {
    const e = this.ext();
    if (!e.nom.trim() || !e.prenom.trim()) { this.extError.set('Indiquez le prénom et le nom de l’auteur.'); return; }
    this.extError.set(null);
    this.emit([...this.authors(), {
      key: `e-${Date.now()}`, interne: false, ref: null, prenom: e.prenom.trim(), nom: e.nom.trim(),
      etablissement: e.etablissement.trim() || null, photoUrl: null,
    }], `${e.prenom} ${e.nom} ajouté en position ${this.authors().length + 1}.`);
    this.ext.set({ prenom: '', nom: '', etablissement: '' });
    this.external.set(false);
  }

  protected remove(i: number): void {
    const a = this.authors()[i];
    this.emit(this.authors().filter((_, j) => j !== i), `${this.name(a)} retiré de la liste.`);
  }

  protected move(i: number, delta: number, refocus = true): void {
    const j = i + delta;
    const list = [...this.authors()];
    if (j < 0 || j >= list.length) return;
    const [a] = list.splice(i, 1);
    list.splice(j, 0, a);
    this.emit(list, `${this.name(a)} déplacé en position ${j + 1} sur ${list.length}.`);
    if (refocus) queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-author="${a.key}"]`)?.focus());
  }

  protected onKey(e: KeyboardEvent, i: number): void {
    if (!e.altKey) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); this.move(i, -1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); this.move(i, 1); }
  }

  protected onDragStart(e: DragEvent, i: number): void {
    this.dragIndex.set(i);
    e.dataTransfer?.setData('text/plain', String(i));
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }

  protected onDragOver(e: DragEvent, i: number): void {
    if (this.dragIndex() === null) return;
    e.preventDefault();
    this.overIndex.set(i);
  }

  protected onDrop(e: DragEvent, i: number): void {
    e.preventDefault();
    const from = this.dragIndex();
    this.dragIndex.set(null);
    this.overIndex.set(null);
    if (from === null || from === i) return;
    this.move(from, i - from, false);
  }

  protected onDragEnd(): void {
    this.dragIndex.set(null);
    this.overIndex.set(null);
  }

  private emit(list: PublicationAuthor[], message: string): void {
    this.authorsChange.emit(list);
    this.announce.set(message);
  }
}
