import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { Avatar } from '../../ui/avatar/avatar';
import { LabPeople, LabPerson, normName } from './lab-people.service';

let seq = 0;

type Option = { kind: 'person'; person: LabPerson } | { kind: 'free'; name: string };

/**
 * Auteurs en pastilles. Un auteur reconnu parmi les chercheurs et doctorants du LIMTIC
 * s'affiche avec son avatar et le lien vers sa fiche ; la saisie propose les membres.
 */
@Component({
  selector: 'app-author-matcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar],
  templateUrl: './author-matcher.html',
  styleUrl: './author-matcher.css',
})
export class AuthorMatcher {
  protected readonly id = `am-${++seq}`;

  readonly authors = input.required<string[]>();
  readonly people = input<LabPerson[]>([]);
  readonly readonly = input(false);
  readonly invalid = input(false);
  readonly labelledBy = input<string | null>(null);

  readonly authorsChange = output<string[]>();

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);

  protected readonly chips = computed(() => this.authors().map(name => ({ name, person: LabPeople.match(name, this.people()) })));
  protected readonly recognized = computed(() => this.chips().filter(c => c.person).length);
  protected readonly options = computed<Option[]>(() => {
    const q = normName(this.query());
    if (!q) return [];
    const taken = new Set(this.authors().map(normName));
    const words = q.split(' ');
    const people = this.people()
      .filter(p => {
        const name = normName(p.name);
        return !taken.has(name) && words.every(w => name.split(' ').some(part => part.startsWith(w)));
      })
      .slice(0, 6)
      .map(person => ({ kind: 'person' as const, person }));
    const exact = people.some(o => normName(o.person.name) === q);
    return exact ? people : [...people, { kind: 'free' as const, name: this.query().trim() }];
  });

  protected onInput(value: string): void {
    this.query.set(value);
    this.active.set(0);
    this.open.set(!!value.trim());
  }

  protected onKey(e: KeyboardEvent): void {
    const list = this.options();
    if (e.key === 'ArrowDown' && list.length) { e.preventDefault(); this.open.set(true); this.active.update(i => (i + 1) % list.length); }
    else if (e.key === 'ArrowUp' && list.length) { e.preventDefault(); this.active.update(i => (i - 1 + list.length) % list.length); }
    else if (e.key === 'Enter' || (e.key === ',' && this.query().trim()) || e.key === ';') {
      if (!this.query().trim()) return;
      e.preventDefault();
      const option = list[this.active()];
      if (option) this.choose(option);
    } else if (e.key === 'Escape' && this.open()) { e.stopPropagation(); this.open.set(false); }
    else if (e.key === 'Backspace' && !this.query() && this.authors().length) this.remove(this.authors().length - 1);
  }

  protected choose(option: Option): void {
    const name = option.kind === 'person' ? option.person.name : option.name;
    if (name && !this.authors().some(a => normName(a) === normName(name))) this.authorsChange.emit([...this.authors(), name]);
    this.query.set('');
    this.open.set(false);
  }

  protected remove(index: number): void {
    this.authorsChange.emit(this.authors().filter((_, i) => i !== index));
  }

  protected close(): void {
    setTimeout(() => this.open.set(false), 120);
  }
}
