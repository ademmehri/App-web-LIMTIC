import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { SUBJECTS } from '../../../contact/contact-form/contact-form';
import { ContactMessage, ContactSubject } from '../../../models/event.model';
import { ContactService } from '../../../services/contact.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminStore } from '../../core/admin-store.service';
import { Avatar } from '../../ui/avatar/avatar';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat, DtTab } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';

const WHEN = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const WEEK = 7 * 24 * 3600 * 1000;

const stateOf = (m: ContactMessage) => (m.traite ? 'TRAITE' : m.lu ? 'LU' : 'NON_LU');

/** Messages du formulaire de contact (GET /api/admin/messages, PATCH /api/admin/messages/{id}). */
@Component({
  selector: 'app-messages-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DataTable, DtCell, Avatar, StatusPill, SidePanel, Icon],
  templateUrl: './messages-admin.html',
  styleUrl: './messages-admin.css',
})
export class MessagesAdminPage {
  private readonly service = inject(ContactService);
  private readonly toast = inject(ToastService);
  private readonly store = inject(AdminStore);

  protected readonly rows = signal<ContactMessage[] | null>(null);
  protected readonly error = signal(false);
  protected readonly openId = signal<number | null>(null);
  protected readonly opened = computed(() => this.rows()?.find(m => m.id === this.openId()) ?? null);

  protected readonly columns: DtColumn<ContactMessage>[] = [
    { key: 'nom', label: 'Expéditeur', primary: true, hideable: false, width: 'md', value: m => m.nom },
    { key: 'objet', label: 'Objet', width: 'sm', value: m => this.subject(m.objet) },
    { key: 'message', label: 'Message', width: 'lg', sortable: false, value: m => m.message },
    { key: 'recu', label: 'Reçu le', width: 'sm', value: m => m.recuLe },
    { key: 'etat', label: 'État', width: 'sm', value: m => ({ TRAITE: 'Traité', LU: 'Lu', NON_LU: 'Non lu' })[stateOf(m)] },
  ];
  protected readonly tabs: DtTab[] = [{ key: 'non-lus', label: 'Non lus' }, { key: 'a-traiter', label: 'À traiter' }, { key: 'traites', label: 'Traités' }];
  protected readonly tabMatch = (m: ContactMessage, tab: string) =>
    tab === 'non-lus' ? !m.lu : tab === 'a-traiter' ? !m.traite : m.traite;
  protected readonly filters: DtFilter<ContactMessage>[] = [
    { key: 'objet', label: 'Objet', options: SUBJECTS.map(s => ({ value: s.value, label: s.label })), match: (m, v) => m.objet === v },
  ];
  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (m: ContactMessage) => boolean) => (rows ? rows.filter(f).length : undefined);
    const now = Date.now();
    return [
      { label: 'Messages', icon: 'inbox', value: rows?.length, apply: {} },
      { label: 'Non lus', icon: 'bell', value: n(m => !m.lu), apply: { tab: 'non-lus' } },
      { label: 'À traiter', icon: 'clock', value: n(m => !m.traite), apply: { tab: 'a-traiter' } },
      { label: 'Reçus cette semaine', icon: 'calendar', value: n(m => now - new Date(m.recuLe).getTime() < WEEK) },
    ];
  });
  protected readonly primary = (m: ContactMessage): DtPrimary => ({ key: 'open', label: 'Lire', emphasis: !m.lu });
  protected readonly actions: DtAction<ContactMessage>[] = [
    { key: 'reply', label: 'Répondre par e-mail', icon: 'mail' },
    { key: 'done', label: 'Marquer comme traité', icon: 'check', when: m => !m.traite },
    { key: 'undone', label: 'Remettre à traiter', icon: 'undo', when: m => m.traite },
    { key: 'unread', label: 'Marquer comme non lu', icon: 'eyeOff', when: m => m.lu },
  ];
  protected readonly key = (m: ContactMessage) => m.id;
  protected readonly label = (m: ContactMessage) => `${m.nom} — ${this.subject(m.objet)}`;
  protected readonly state = stateOf;

  constructor() {
    this.load();
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    this.service.messages().subscribe({
      next: list => this.rows.set([...list].sort((a, b) => b.recuLe.localeCompare(a.recuLe))),
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected subject(s: ContactSubject): string {
    return SUBJECTS.find(x => x.value === s)?.label ?? s;
  }

  protected when(iso: string): string {
    return WHEN.format(new Date(iso)).replace(':', ' h ');
  }

  protected onAction(e: DtActionEvent<ContactMessage>): void {
    const m = e.row;
    if (e.key === 'open') this.open(m);
    else if (e.key === 'reply') window.location.href = this.replyHref(m);
    else if (e.key === 'done') this.update(m, { traite: true, lu: true }, 'Message marqué comme traité.');
    else if (e.key === 'undone') this.update(m, { traite: false }, 'Message remis à traiter.');
    else if (e.key === 'unread') this.update(m, { lu: false }, 'Message marqué comme non lu.');
  }

  protected open(m: ContactMessage): void {
    this.openId.set(m.id);
    if (!m.lu) this.update(m, { lu: true });
  }

  protected update(m: ContactMessage, patch: Partial<Pick<ContactMessage, 'lu' | 'traite'>>, message?: string): void {
    this.service.updateMessage(m.id, patch).subscribe({
      next: saved => {
        this.rows.update(list => list?.map(x => (x.id === saved.id ? { ...saved } : x)) ?? null);
        this.store.unreadMessages.set((this.rows() ?? []).filter(x => !x.lu).length);
        if (message) {
          const before = { lu: m.lu, traite: m.traite };
          this.toast.success(message, { label: 'Annuler', run: () => this.update(saved, before) });
        }
      },
      error: err => this.toast.error(httpErrorMessage(err, 'La mise à jour du message a échoué.')),
    });
  }

  /** Réponse dans le client de messagerie de l'administrateur. */
  protected replyHref(m: ContactMessage): string {
    const subject = encodeURIComponent(`Re : ${this.subject(m.objet)} — LIMTIC`);
    const body = encodeURIComponent(`\n\n---\nLe ${this.when(m.recuLe)}, ${m.nom} a écrit :\n${m.message}`);
    return `mailto:${m.email}?subject=${subject}&body=${body}`;
  }
}
