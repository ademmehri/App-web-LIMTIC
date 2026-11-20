import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpEventType } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';

import { EventProposal, EventType, LabEvent } from '../../../models/event.model';
import { EventService } from '../../../services/event.service';
import { STATUS_LABEL, TYPE_LABEL, dayKey, statusOf } from '../../../events/event-dates';
import { EVENT_TYPES } from '../../../events/event-filter-state';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminStore } from '../../core/admin-store.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { frDate, plural } from '../../members/format';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat, DtTab } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { EventQuickForm, UploadState } from '../event-quick-form/event-quick-form';
import { EventsCalendarAdmin } from '../events-calendar-admin/events-calendar-admin';
import { TYPE_TONE, blankEvent, partsOf } from '../event-time';
import { importLot, openImport } from '../../import/import-link';

const WHEN = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', weekday: 'short', day: 'numeric', month: 'short' });

/** Événements (/admin/evenements) : calendrier ou liste, création rapide, propositions à valider. */
@Component({
  selector: 'app-events-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, DataTable, DtCell, StatusPill, SidePanel, ConfirmDialog, EventQuickForm, EventsCalendarAdmin],
  templateUrl: './events-admin-page.html',
  styleUrls: ['./events-admin-page.css', './events-admin-side.css'],
})
export class EventsAdminPage {
  private readonly service = inject(EventService);
  private readonly store = inject(AdminStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly types = EVENT_TYPES;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly tone = TYPE_TONE;
  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });

  protected readonly view = signal<'calendrier' | 'liste'>(this.route.snapshot.queryParamMap.get('affichage') === 'liste' ? 'liste' : 'calendrier');
  protected readonly month = signal(dayKey(new Date()).slice(0, 7));
  protected readonly hidden = signal<ReadonlySet<EventType>>(new Set());
  protected readonly rows = signal<LabEvent[] | null>(null);
  protected readonly error = signal(false);
  protected readonly proposals = computed(() => this.store.proposals());

  protected readonly creating = signal<LabEvent | null>(null);
  protected readonly files = signal<File[]>([]);
  protected readonly upload = signal<UploadState | null>(null);
  protected readonly submitted = signal(false);
  protected readonly busy = signal(false);
  protected readonly toDelete = signal<LabEvent | null>(null);

  protected readonly rooms = computed(() => [...new Set((this.rows() ?? []).map(e => e.lieu).filter((l): l is string => !!l))].sort((a, b) => a.localeCompare(b, 'fr')));

  protected readonly upcoming = computed(() => {
    const now = Date.now();
    return (this.rows() ?? [])
      .filter(e => new Date(e.fin).getTime() >= now)
      .sort((a, b) => a.debut.localeCompare(b.debut))
      .slice(0, 4);
  });

  protected readonly typeCounts = computed(() => {
    const m = this.month();
    const counts = new Map<EventType, number>();
    for (const e of this.rows() ?? []) if (dayKey(e.debut).startsWith(m)) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
    return counts;
  });

  // ── Vue liste ──────────────────────────────────────────────────────
  protected readonly columns: DtColumn<LabEvent>[] = [
    { key: 'titre', label: 'Événement', primary: true, hideable: false, width: 'lg', value: e => e.titre },
    { key: 'type', label: 'Type', width: 'sm', value: e => TYPE_LABEL[e.type] },
    { key: 'dates', label: 'Dates', width: 'md', value: e => e.debut },
    { key: 'lieu', label: 'Lieu', width: 'md', value: e => e.lieu },
    { key: 'statut', label: 'Statut', width: 'sm', value: e => STATUS_LABEL[statusOf(e, new Date())] },
    { key: 'labo', label: 'Organisé par le labo', width: 'sm', value: e => (e.organiseParLabo ? 'Oui' : 'Non') },
    { key: 'photos', label: 'Photos', align: 'end', width: 'xs', value: e => e.galerie.length },
    { key: 'publication', label: 'Publication', width: 'sm', visible: false, value: e => (e.publie === false ? 'Brouillon' : 'Publié') },
  ];
  protected readonly tabs: DtTab[] = [{ key: 'a-venir', label: 'À venir' }, { key: 'en-cours', label: 'En cours' }, { key: 'passes', label: 'Passés' }];
  protected readonly tabMatch = (e: LabEvent, tab: string) =>
    statusOf(e, new Date()) === ({ 'a-venir': 'A_VENIR', 'en-cours': 'EN_COURS', passes: 'PASSE' } as const)[tab as 'a-venir'];
  protected readonly filters = computed<DtFilter<LabEvent>[]>(() => [
    { key: 'type', label: 'Type', options: EVENT_TYPES.map(t => ({ value: t, label: TYPE_LABEL[t] })), match: (e, v) => e.type === v },
    { key: 'axe', label: 'Axe', options: this.options().axes.map(a => ({ value: a.slug, label: a.nom })), match: (e, v) => e.axe?.slug === v },
    { key: 'labo', label: 'Organisation', options: [{ value: 'oui', label: 'Organisés par le labo' }, { value: 'non', label: 'Externes' }], match: (e, v) => e.organiseParLabo === (v === 'oui') },
  ]);
  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (e: LabEvent) => boolean) => (rows ? rows.filter(f).length : undefined);
    const year = String(new Date().getFullYear());
    return [
      { label: 'À venir', icon: 'calendar', value: n(e => statusOf(e, new Date()) === 'A_VENIR'), apply: { tab: 'a-venir' } },
      { label: `Organisés par le labo en ${year}`, icon: 'award', value: n(e => e.organiseParLabo && e.debut.startsWith(year)) },
      { label: 'Sans photos (passés)', icon: 'alert', value: n(e => statusOf(e, new Date()) === 'PASSE' && !e.galerie.length), apply: { tab: 'passes' } },
      { label: 'Propositions à valider', icon: 'clock', value: rows ? this.proposals().length : undefined },
    ];
  });
  protected readonly primary = (): DtPrimary => ({ key: 'edit', label: 'Modifier' });
  protected readonly actions: DtAction<LabEvent>[] = [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'view', label: 'Voir la page publique', icon: 'external', when: e => !!e.slug },
    { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true },
  ];
  protected readonly key = (e: LabEvent) => e.id;
  protected readonly lot = importLot;
  protected readonly label = (e: LabEvent) => e.titre;
  protected readonly status = (e: LabEvent) => statusOf(e, new Date());
  protected readonly toneOf = (e: LabEvent) => TYPE_TONE[e.type];
  protected readonly typeOf = (e: LabEvent) => TYPE_LABEL[e.type];

  constructor() {
    this.load();
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    this.service.adminList().subscribe({
      next: list => this.rows.set([...list].sort((a, b) => b.debut.localeCompare(a.debut))),
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected setView(v: 'calendrier' | 'liste'): void {
    this.view.set(v);
    this.router.navigate([], { relativeTo: this.route, queryParams: { affichage: v === 'liste' ? 'liste' : null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected toggleType(t: EventType): void {
    this.hidden.update(h => {
      const next = new Set(h);
      if (next.has(t)) next.delete(t); else next.add(t);
      return next;
    });
  }

  protected when(e: LabEvent): { day: string; time: string } {
    return { day: WHEN.format(new Date(e.debut)), time: `${partsOf(e.debut).time.replace(':', 'h')} – ${partsOf(e.fin).time.replace(':', 'h')}` };
  }

  protected dates(e: LabEvent): string {
    const a = partsOf(e.debut);
    const b = partsOf(e.fin);
    return a.date === b.date
      ? `${frDate(a.date)}, ${a.time.replace(':', 'h')}–${b.time.replace(':', 'h')}`
      : `${frDate(a.date)} → ${frDate(b.date)}`;
  }

  protected speakerName(s: { prenom: string; nom: string }): string {
    return `${s.prenom} ${s.nom}`.trim();
  }

  // ── Création rapide ────────────────────────────────────────────────
  protected openCreate(date = ''): void {
    this.files.set([]);
    this.upload.set(null);
    this.submitted.set(false);
    this.creating.set(blankEvent(date || dayKey(new Date())));
  }

  protected openEvent(e: LabEvent): void {
    this.router.navigate(['/admin/evenements', e.id]);
  }

  protected create(form: EventQuickForm): void {
    const draft = this.creating();
    this.submitted.set(true);
    if (!draft || Object.keys(form.errors()).length) return;
    this.busy.set(true);
    const event: LabEvent = { ...draft, resume: draft.resume || draft.titre, publie: false };
    const total = this.files().reduce((n, f) => n + f.size, 0);
    this.upload.set(total ? { loaded: 0, total, startedAt: Date.now() } : null);
    this.service.saveWithProgress(event, { image: null, pdf: null, gallery: [], attachments: this.files() }).subscribe({
      next: ev => {
        if (ev.type === HttpEventType.UploadProgress) this.upload.set({ loaded: ev.loaded, total: ev.total ?? total, startedAt: this.upload()?.startedAt ?? Date.now() });
        if (ev.type === HttpEventType.Response && ev.body) {
          const saved = ev.body;
          this.busy.set(false);
          this.creating.set(null);
          this.toast.success(`Événement « ${saved.titre} » créé : complétez le programme et la galerie.`);
          this.router.navigate(['/admin/evenements', saved.id]);
        }
      },
      error: err => {
        this.busy.set(false);
        this.upload.set(null);
        this.toast.error(httpErrorMessage(err, 'La création de l’événement a échoué.'));
      },
    });
  }

  // ── Liste : actions ────────────────────────────────────────────────
  protected onAction(e: DtActionEvent<LabEvent>): void {
    if (e.key === 'edit') this.openEvent(e.row);
    else if (e.key === 'view') window.open(`/evenements/${e.row.slug}`, '_blank', 'noopener');
    else if (e.key === 'delete') this.toDelete.set(e.row);
  }

  protected confirmDelete(): void {
    const e = this.toDelete();
    if (!e) return;
    this.busy.set(true);
    this.service.remove(e.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.rows.update(list => list?.filter(x => x.id !== e.id) ?? null);
        this.toast.success(`Événement « ${e.titre} » supprimé.`);
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'La suppression a échoué.')); },
    });
  }

  protected deleteMany(list: LabEvent[]): void {
    forkJoin(list.map(e => this.service.remove(e.id).pipe(catchError(() => of('error' as const))))).subscribe(results => {
      const failed = results.filter(r => r === 'error').length;
      if (list.length - failed) this.toast.success(`${plural(list.length - failed, 'événement supprimé', 'événements supprimés')}.`);
      if (failed) this.toast.error(`${plural(failed, 'suppression a échoué', 'suppressions ont échoué')}.`);
      this.load();
    });
  }

  // ── Propositions ───────────────────────────────────────────────────
  protected decide(p: EventProposal, accept: boolean): void {
    this.store.decideProposal(p, accept ? 'VALIDEE' : 'REJETEE').subscribe({
      next: () => {
        this.toast.success(`Proposition ${accept ? 'validée' : 'refusée'} : « ${p.titre} ».`, {
          label: 'Annuler',
          run: () => this.store.decideProposal(p, 'EN_ATTENTE').subscribe(),
        });
        if (accept) this.load();
      },
      error: err => this.toast.error(httpErrorMessage(err, 'La décision n’a pas pu être enregistrée.')),
    });
  }

  protected openImport(): void {
    openImport(this.router, 'evenements', '/admin/evenements');
  }
}
