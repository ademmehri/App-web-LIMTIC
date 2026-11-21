import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';

import { SUBJECTS } from '../../../contact/contact-form/contact-form';
import { ContactMessage, ContactMessagePatch } from '../../../models/event.model';
import { AxisService } from '../../../services/axis.service';
import { ContactService } from '../../../services/contact.service';
import { SiteSettingsService } from '../../../services/site-settings.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AuditFilters, PeriodPreset, PeriodValue, periodBounds } from '../../audit/audit-filters/audit-filters';
import { AdminStore } from '../../core/admin-store.service';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { MessageDetail } from '../message-detail/message-detail';
import { dayOf, messageTitle, subjectLabel } from '../message-format';
import { MessageList } from '../message-list/message-list';

type View = 'non-lus' | 'tous' | 'traites' | 'archives';

const VIEWS: { key: View; label: string; empty: string }[] = [
  { key: 'non-lus', label: 'Non lus', empty: 'Aucun message non lu' },
  { key: 'tous', label: 'Tous', empty: 'Aucun message' },
  { key: 'traites', label: 'Traités', empty: 'Aucun message traité' },
  { key: 'archives', label: 'Archivés', empty: 'Aucun message archivé' },
];
const PRESETS: PeriodPreset[] = ['24h', '7j', '30j', 'annee', 'tout', 'perso'];
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const inView = (m: ContactMessage, v: View) =>
  v === 'archives' ? !!m.archive : !m.archive && (v === 'tous' || (v === 'non-lus' ? !m.lu : m.traite));

/**
 * Boîte de réception des messages de contact (`/admin/messages`) : liste à gauche, message
 * ouvert à droite. État (vue, recherche, tri, filtres, période, message ouvert) dans l'URL.
 */
@Component({
  selector: 'app-inbox-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, AuditFilters, ConfirmDialog, MessageList, MessageDetail],
  templateUrl: './inbox-page.html',
  styleUrls: ['./inbox-page.css', './inbox-toolbar.css'],
  host: { '(document:keydown)': 'onShortcut($event)', '(document:click)': 'onDocClick($event)' },
})
export class InboxPage {
  private readonly service = inject(ContactService);
  private readonly toast = inject(ToastService);
  private readonly store = inject(AdminStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly list = viewChild(MessageList);
  protected readonly site = inject(SiteSettingsService);

  protected readonly views = VIEWS;
  protected readonly subjects = SUBJECTS;
  protected readonly messages = signal<ContactMessage[] | null>(null);
  protected readonly error = signal(false);
  protected readonly checked = signal<ReadonlySet<number>>(new Set());
  protected readonly busy = signal(false);
  protected readonly noteBusy = signal(false);
  protected readonly confirmDelete = signal<ContactMessage | null>(null);
  protected readonly menu = signal<'tri' | 'filtres' | null>(null);
  protected readonly helpOpen = signal(false);
  /** Message lu à l'ouverture : il reste dans la vue « Non lus » jusqu'au changement de message. */
  private readonly sticky = signal<number | null>(null);

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly axes = toSignal(inject(AxisService).list().pipe(map(d => d.axes), catchError(() => of([]))), { initialValue: [] });

  protected readonly view = computed<View>(() => (VIEWS.find(v => v.key === this.params().get('vue'))?.key ?? 'tous'));
  protected readonly q = computed(() => this.params().get('q') ?? '');
  protected readonly sort = computed(() => (this.params().get('tri') === 'ancien' ? 'ancien' : 'recent'));
  protected readonly subject = computed(() => this.params().get('objet') ?? '');
  protected readonly axis = computed(() => this.params().get('axe') ?? '');
  protected readonly period = computed<PeriodValue>(() => {
    const p = this.params();
    const raw = p.get('periode') as PeriodPreset | null;
    const preset = raw && PRESETS.includes(raw) ? raw : p.get('du') || p.get('au') ? 'perso' : 'tout';
    return { preset, du: p.get('du') ?? '', au: p.get('au') ?? '' };
  });
  protected readonly openedId = computed(() => Number(this.params().get('message')) || null);
  protected readonly viewLabel = computed(() => VIEWS.find(v => v.key === this.view())!.label);
  protected readonly filterCount = computed(() => (this.subject() ? 1 : 0) + (this.axis() ? 1 : 0));

  protected readonly counts = computed(() => {
    const all = this.messages() ?? [];
    return Object.fromEntries(VIEWS.map(v => [v.key, all.filter(m => inView(m, v.key)).length])) as Record<View, number>;
  });

  protected readonly filtered = computed<ContactMessage[] | null>(() => {
    const all = this.messages();
    if (!all) return null;
    const view = this.view();
    const terms = norm(this.q()).split(/\s+/).filter(Boolean);
    const { du, au } = periodBounds(this.period());
    const sticky = this.sticky();
    const list = all.filter(m =>
      (inView(m, view) || m.id === sticky)
      && (!this.subject() || m.objet === this.subject())
      && (!this.axis() || m.axe === this.axis())
      && (!du || (du.length > 10 ? Date.parse(m.recuLe) >= Date.parse(du) : dayOf(m.recuLe) >= du))
      && (!au || dayOf(m.recuLe) <= au)
      && (!terms.length || terms.every(t => norm(`${m.nom} ${m.email} ${m.message}`).includes(t))));
    return list.sort((a, b) => (this.sort() === 'ancien' ? 1 : -1) * a.recuLe.localeCompare(b.recuLe));
  });

  protected readonly opened = computed(() => this.messages()?.find(m => m.id === this.openedId()) ?? null);
  protected readonly openedAxis = computed(() => this.axes().find(a => a.slug === this.opened()?.axe)?.nom ?? null);
  protected readonly emptyTitle = computed(() => {
    const filtered = this.q() || this.filterCount() || this.period().preset !== 'tout';
    return filtered ? 'Aucun message ne correspond' : VIEWS.find(v => v.key === this.view())!.empty;
  });
  protected readonly isFiltered = computed(() => !!(this.q() || this.filterCount() || this.period().preset !== 'tout'));

  constructor() {
    this.load();
  }

  protected load(): void {
    this.messages.set(null);
    this.error.set(false);
    this.service.messages().subscribe({
      next: list => {
        this.messages.set(list);
        this.syncCounter();
        const m = this.opened();
        if (m && !m.lu) this.patch(m, { lu: true });
      },
      error: () => { this.messages.set([]); this.error.set(true); },
    });
  }

  // ── URL ───────────────────────────────────────────────────────────
  protected navigate(params: Params): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected setView(v: View): void {
    this.sticky.set(null);
    this.checked.set(new Set());
    this.navigate({ vue: v === 'tous' ? null : v, message: null });
  }

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  protected search(value: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.navigate({ q: value.trim() || null }), 250);
  }

  protected setPeriod(p: PeriodValue): void {
    this.navigate({
      periode: p.preset === 'tout' ? null : p.preset,
      du: p.preset === 'perso' ? p.du || null : null,
      au: p.preset === 'perso' ? p.au || null : null,
    });
  }

  protected resetFilters(): void {
    this.navigate({ q: null, objet: null, axe: null, periode: null, du: null, au: null });
    const input = this.host.nativeElement.querySelector<HTMLInputElement>('.search input');
    if (input) input.value = '';
  }

  protected toggleMenu(name: 'tri' | 'filtres'): void {
    this.menu.update(m => (m === name ? null : name));
  }

  protected onDocClick(e: MouseEvent): void {
    if (this.menu() && !(e.target as HTMLElement).closest('.anchor')) this.menu.set(null);
  }

  // ── Ouverture ─────────────────────────────────────────────────────
  protected open(id: number): void {
    const m = this.messages()?.find(x => x.id === id);
    if (!m) return;
    this.sticky.set(m.lu ? null : id);
    this.navigate({ message: id });
    if (!m.lu) this.patch(m, { lu: true });
  }

  protected close(): void {
    this.navigate({ message: null });
    queueMicrotask(() => this.list()?.focus());
  }

  // ── Actions ───────────────────────────────────────────────────────
  private patch(m: ContactMessage, change: ContactMessagePatch, success?: string, undo?: ContactMessagePatch): void {
    this.busy.set(true);
    this.service.updateMessage(m.id, change).subscribe({
      next: saved => {
        this.busy.set(false);
        this.messages.update(list => list?.map(x => (x.id === saved.id ? { ...x, ...saved } : x)) ?? null);
        this.syncCounter();
        if (success) this.toast.success(success, undo ? { label: 'Annuler', run: () => this.patch(saved, undo) } : undefined);
      },
      error: err => {
        this.busy.set(false);
        this.toast.error(httpErrorMessage(err, 'La mise à jour du message a échoué. Réessayez.'));
      },
    });
  }

  protected toggleRead(m: ContactMessage): void {
    if (m.lu) {
      this.sticky.set(m.id);
      this.patch(m, { lu: false }, 'Message marqué comme non lu.', { lu: true });
    } else {
      this.patch(m, { lu: true });
    }
  }

  protected toggleDone(m: ContactMessage): void {
    this.patch(m, m.traite ? { traite: false } : { traite: true, lu: true },
      m.traite ? 'Message remis à traiter.' : 'Message marqué comme traité.', { traite: m.traite, lu: m.lu });
  }

  protected toggleArchive(m: ContactMessage): void {
    const next = this.neighbour(m.id);
    this.patch(m, { archive: !m.archive }, m.archive ? 'Message désarchivé.' : 'Message archivé.', { archive: !!m.archive });
    if (!m.archive && this.view() !== 'archives') this.navigate({ message: next });
  }

  protected reply(m: ContactMessage): void {
    const subject = encodeURIComponent(`Re : ${messageTitle(m)}`);
    const quoted = m.message.split('\n').map(l => `> ${l}`).join('\n');
    const body = encodeURIComponent(`\n\n\nLe ${new Date(m.recuLe).toLocaleString('fr-FR', { timeZone: 'Africa/Tunis', dateStyle: 'short', timeStyle: 'short' })}, ${m.nom} a écrit :\n${quoted}`);
    if (typeof window !== 'undefined') window.location.href = `mailto:${m.email}?subject=${subject}&body=${body}`;
  }

  protected copy(m: ContactMessage): void {
    const fail = () => this.toast.error('Copie impossible : sélectionnez l’adresse à la main.');
    if (typeof navigator === 'undefined' || !navigator.clipboard) { fail(); return; }
    navigator.clipboard.writeText(m.email).then(() => this.toast.success(`Adresse copiée : ${m.email}`), fail);
  }

  protected saveNote(m: ContactMessage, text: string): void {
    this.noteBusy.set(true);
    this.service.updateMessage(m.id, { noteInterne: text || null }).subscribe({
      next: saved => {
        this.noteBusy.set(false);
        this.messages.update(list => list?.map(x => (x.id === saved.id ? { ...x, ...saved } : x)) ?? null);
        this.toast.success('Note interne enregistrée.');
      },
      error: err => {
        this.noteBusy.set(false);
        this.toast.error(httpErrorMessage(err, 'La note n’a pas pu être enregistrée. Votre texte est conservé : réessayez.'));
      },
    });
  }

  protected remove(m: ContactMessage): void {
    this.confirmDelete.set(null);
    const next = this.neighbour(m.id);
    this.busy.set(true);
    this.service.deleteMessage(m.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.messages.update(list => list?.filter(x => x.id !== m.id) ?? null);
        this.syncCounter();
        this.navigate({ message: next });
        this.toast.success('Message supprimé définitivement.');
      },
      error: err => {
        this.busy.set(false);
        this.toast.error(httpErrorMessage(err, 'La suppression a échoué. Réessayez.'));
      },
    });
  }

  /** Message suivant (ou précédent) dans la liste, pour enchaîner après un archivage ou une suppression. */
  private neighbour(id: number): number | null {
    const ids = (this.filtered() ?? []).map(m => m.id);
    const i = ids.indexOf(id);
    return ids[i + 1] ?? ids[i - 1] ?? null;
  }

  // ── Sélection multiple ────────────────────────────────────────────
  protected toggleCheck(id: number): void {
    this.checked.update(s => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  protected clearChecked(): void {
    this.checked.set(new Set());
  }

  protected onTabKey(e: KeyboardEvent): void {
    const keys = VIEWS.map(v => v.key);
    const i = keys.indexOf(this.view());
    const next = ({ ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: keys.length - 1 } as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const key = keys[(next + keys.length) % keys.length];
    this.setView(key);
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>(`#vue-${key}`)?.focus());
  }

  protected toggleAll(): void {
    const ids = (this.filtered() ?? []).map(m => m.id);
    this.checked.set(this.checked().size === ids.length ? new Set() : new Set(ids));
  }

  protected bulk(change: ContactMessagePatch, label: string): void {
    const ids = [...this.checked()];
    if (!ids.length) return;
    this.busy.set(true);
    forkJoin(ids.map(id => this.service.updateMessage(id, change).pipe(catchError(() => of(null))))).subscribe(results => {
      this.busy.set(false);
      const ok = results.filter((r): r is ContactMessage => !!r);
      this.messages.update(list => list?.map(x => ok.find(r => r.id === x.id) ?? x) ?? null);
      this.checked.set(new Set());
      this.syncCounter();
      if (ok.length) this.toast.success(`${ok.length} message${ok.length > 1 ? 's' : ''} ${label}.`);
      if (ok.length < ids.length) this.toast.error(`${ids.length - ok.length} message${ids.length - ok.length > 1 ? 's n’ont' : ' n’a'} pas pu être mis à jour.`);
    });
  }

  private syncCounter(): void {
    this.store.unreadMessages.set((this.messages() ?? []).filter(m => !m.lu && !m.archive).length);
  }

  // ── Raccourcis clavier ────────────────────────────────────────────
  protected onShortcut(e: KeyboardEvent): void {
    const t = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (this.confirmDelete() || (this.helpOpen() && e.key !== 'Escape' && e.key !== '?')) return;
    const m = this.opened();
    switch (e.key) {
      case '?': e.preventDefault(); this.helpOpen.update(v => !v); break;
      case 'Escape': if (this.helpOpen()) this.helpOpen.set(false); else if (this.menu()) this.menu.set(null); break;
      case 'ArrowDown':
      case 'ArrowUp': {
        if (t.closest('[role="listbox"], [role="tablist"]')) return;
        const ids = (this.filtered() ?? []).map(x => x.id);
        if (!ids.length) return;
        e.preventDefault();
        const i = ids.indexOf(m?.id ?? -1);
        const id = ids[e.key === 'ArrowDown' ? Math.min(ids.length - 1, i + 1) : Math.max(0, i - 1)];
        this.open(id);
        this.list()?.reveal(id);
        break;
      }
      case 'e':
      case 'E': if (m) { e.preventDefault(); this.toggleArchive(m); } break;
      case 'r':
      case 'R': if (m) { e.preventDefault(); this.reply(m); } break;
    }
  }

  protected subjectLabel = subjectLabel;
}
