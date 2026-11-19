import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon, IconName } from '../../../shared/icon/icon';
import { AdminAccess } from '../../core/admin-access.service';
import { AdminStore } from '../../core/admin-store.service';

interface Notice {
  key: string;
  icon: IconName;
  text: string;
  detail: string;
  link: string;
  query: Record<string, string> | null;
}

const MAX = 6;

@Component({
  selector: 'app-notification-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './notification-menu.html',
  styleUrl: './notification-menu.css',
  host: { '(document:click)': 'onDocClick($event)', '(keydown.escape)': 'close(true)' },
})
export class NotificationMenu {
  private readonly store = inject(AdminStore);
  private readonly access = inject(AdminAccess);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly open = signal(false);

  protected readonly notices = computed<Notice[]>(() => {
    const pubs = this.store.publications() ?? [];
    if (this.access.isStaff()) {
      const pending = pubs.filter(p => p.statut === 'EN_ATTENTE').map<Notice>(p => ({
        key: `p${p.id}`, icon: 'file', text: p.titre,
        detail: `Publication à valider · ${[p.comptePrenom, p.compteNom].filter(Boolean).join(' ')}`,
        link: '/admin/publications', query: { statut: 'EN_ATTENTE', q: p.titre },
      }));
      const events = this.store.proposals().map<Notice>(e => ({
        key: `e${e.id}`, icon: 'calendar', text: e.titre,
        detail: `Proposition d’événement · ${e.proposePar}`,
        link: '/admin/evenements', query: null,
      }));
      const unread = this.store.unreadMessages();
      const messages: Notice[] = unread > 0
        ? [{ key: 'm', icon: 'inbox', text: `${unread} message${unread > 1 ? 's' : ''} non lu${unread > 1 ? 's' : ''}`, detail: 'Formulaire de contact', link: '/admin/messages', query: null }]
        : [];
      return [...pending, ...events, ...messages];
    }
    return pubs
      .filter(p => p.statut === 'REJETEE' || p.statut === 'EN_ATTENTE')
      .map<Notice>(p => ({
        key: `p${p.id}`, icon: p.statut === 'REJETEE' ? 'alert' : 'clock', text: p.titre,
        detail: p.statut === 'REJETEE' ? 'Publication rejetée — à corriger' : 'En attente de validation',
        link: '/admin/mes-publications', query: { q: p.titre },
      }));
  });

  protected readonly visible = computed(() => this.notices().slice(0, MAX));
  protected readonly count = computed(() => this.notices().length);

  protected toggle(): void {
    this.open.update(v => !v);
  }

  protected close(refocus = false): void {
    if (!this.open()) return;
    this.open.set(false);
    if (refocus) this.host.nativeElement.querySelector<HTMLElement>('.bell')?.focus();
  }

  protected onDocClick(e: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }
}
