import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Navbar } from '../../../navbar/navbar';
import { Icon } from '../../../shared/icon/icon';
import { ContactService } from '../../../services/contact.service';
import { ContactMessage, ContactSubject } from '../../../models/event.model';
import { SUBJECTS } from '../../contact-form/contact-form';
import { ADMIN_SHELL } from '../../../admin/core/admin-shell';

const DATE = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Messages reçus par le formulaire de contact (/admin/messages). */
@Component({
  selector: 'app-messages-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, Icon],
  templateUrl: './messages-admin.html',
  styleUrls: ['../../../director/director-admin/director-admin.css', './messages-admin.css'],
})
export class MessagesAdmin {
  protected readonly inShell = inject(ADMIN_SHELL, { optional: true }) ?? false;
  private readonly service = inject(ContactService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly subjects = SUBJECTS;
  protected readonly messages = signal<ContactMessage[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly selectedId = signal<number | null>(null);

  protected readonly fObjet = signal<ContactSubject | ''>('');
  protected readonly fLu = signal<'' | 'non-lus' | 'lus'>('');
  protected readonly fDu = signal('');
  protected readonly fAu = signal('');

  protected readonly filtered = computed(() => this.messages().filter(m =>
    (!this.fObjet() || m.objet === this.fObjet())
    && (!this.fLu() || (this.fLu() === 'lus') === m.lu)
    && (!this.fDu() || m.recuLe.slice(0, 10) >= this.fDu())
    && (!this.fAu() || m.recuLe.slice(0, 10) <= this.fAu()))
    .sort((a, b) => b.recuLe.localeCompare(a.recuLe)));
  protected readonly selected = computed(() => this.messages().find(m => m.id === this.selectedId()) ?? null);
  protected readonly unread = computed(() => this.messages().filter(m => !m.lu).length);

  constructor() {
    inject(Title).setTitle('Messages de contact — Administration LIMTIC');
    this.service.messages().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.messages.set(list); this.loading.set(false); },
      error: () => { this.loading.set(false); this.error.set(true); },
    });
  }

  protected subjectLabel(s: ContactSubject): string {
    return SUBJECTS.find(x => x.value === s)?.label ?? s;
  }

  protected date(iso: string): string {
    return DATE.format(new Date(iso)).replace(':', 'h');
  }

  protected value(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected open(m: ContactMessage): void {
    this.selectedId.set(m.id);
    if (!m.lu) this.update(m, { lu: true });
  }

  protected update(m: ContactMessage, patch: Partial<Pick<ContactMessage, 'lu' | 'traite'>>): void {
    this.service.updateMessage(m.id, patch).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(saved =>
      this.messages.update(l => l.map(x => (x.id === saved.id ? { ...saved } : x))));
  }

  /** Réponse dans le client de messagerie de l'administrateur. */
  protected replyHref(m: ContactMessage): string {
    const subject = encodeURIComponent(`Re : ${this.subjectLabel(m.objet)} — LIMTIC`);
    const body = encodeURIComponent(`\n\n---\nLe ${this.date(m.recuLe)}, ${m.nom} a écrit :\n${m.message}`);
    return `mailto:${m.email}?subject=${subject}&body=${body}`;
  }
}
