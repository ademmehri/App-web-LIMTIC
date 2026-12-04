import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpEventType } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { LabEvent } from '../../../models/event.model';
import { EventService } from '../../../services/event.service';
import { STATUS_LABEL, TYPE_LABEL, statusOf } from '../../../events/event-dates';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { FileDropzone, formatSize } from '../../ui/file-dropzone/file-dropzone';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { EventQuickForm, UploadState } from '../event-quick-form/event-quick-form';
import { GalleryManager, PhotoDraft, photoKey } from '../gallery-manager/gallery-manager';
import { ScheduleBuilder } from '../schedule-builder/schedule-builder';
import { partsOf } from '../event-time';

type Tab = 'informations' | 'programme' | 'galerie' | 'publication';
const TABS: { key: Tab; label: string }[] = [
  { key: 'informations', label: 'Informations' },
  { key: 'programme', label: 'Programme' },
  { key: 'galerie', label: 'Galerie' },
  { key: 'publication', label: 'Publication' },
];

/** Page complète de modification d'un événement (/admin/evenements/:id). */
@Component({
  selector: 'app-event-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, StatusPill, ConfirmDialog, FileDropzone, EventQuickForm, ScheduleBuilder, GalleryManager],
  templateUrl: './event-editor.html',
  styleUrls: ['./event-editor.css'],
})
export class EventEditor {
  private readonly service = inject(EventService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly tabs = TABS;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly formatSize = formatSize;
  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });

  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly event = signal<LabEvent | null>(null);
  protected readonly photos = signal<PhotoDraft[]>([]);
  protected readonly attachments = signal<File[]>([]);
  protected readonly programmePdf = signal<File | null>(null);
  protected readonly tab = signal<Tab>('informations');
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly upload = signal<UploadState | null>(null);
  protected readonly confirmLeave = signal(false);
  protected readonly rooms = signal<string[]>([]);
  private snapshot = '';

  protected readonly dirty = computed(() => {
    const e = this.event();
    return !!e && (JSON.stringify({ e, p: this.photos().map(p => [p.key, p.legende, p.alt]) }) !== this.snapshot
      || this.attachments().length > 0 || !!this.programmePdf() || this.photos().some(p => p.file));
  });
  protected readonly status = computed(() => {
    const e = this.event();
    return e?.debut && e.fin ? statusOf(e, new Date()) : null;
  });
  protected readonly statusLabel = computed(() => (this.status() ? STATUS_LABEL[this.status()!] : ''));
  protected readonly speakerNames = computed(() => (this.event()?.intervenants ?? []).map(s => `${s.prenom} ${s.nom}`.trim()));
  protected readonly tabErrors = computed<Record<Tab, number>>(() => {
    const e = this.event();
    if (!e || !this.submitted()) return { informations: 0, programme: 0, galerie: 0, publication: 0 };
    const info = [!e.titre.trim(), !e.debut || !e.fin || e.fin <= e.debut, !e.resume.trim(), !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.slug),
      !!e.lienInscription && !/^https?:\/\//.test(e.lienInscription)].filter(Boolean).length;
    const programme = e.programme.reduce((n, d) => n + d.creneaux.filter(s => !s.titre.trim() || !s.debut || !s.fin || s.fin <= s.debut).length, 0);
    const galerie = this.photos().filter(p => !p.alt.trim()).length;
    return { informations: info, programme, galerie, publication: 0 };
  });

  constructor() {
    this.service.adminList().subscribe({
      next: list => {
        const found = list.find(e => e.id === this.id);
        this.rooms.set([...new Set(list.map(e => e.lieu).filter((l): l is string => !!l))].sort((a, b) => a.localeCompare(b, 'fr')));
        if (!found) { this.loading.set(false); this.notFound.set(true); return; }
        // Photos de l'événement (BUG-22)
        this.service.withGallery(found).subscribe(full => {
          this.fill(full);
          this.loading.set(false);
        });
      },
      error: () => { this.loading.set(false); this.notFound.set(true); },
    });
  }

  private fill(e: LabEvent): void {
    const copy = structuredClone(e);
    copy.publie ??= true;
    copy.aLaUne ??= false;
    copy.piecesJointes ??= [];
    this.event.set(copy);
    this.photos.set([...copy.galerie].sort((a, b) => a.ordre - b.ordre).map(g => ({
      key: photoKey(), id: g.id, url: g.url, file: null, titre: g.titre, legende: g.legende ?? '', alt: g.alt,
    })));
    this.attachments.set([]);
    this.programmePdf.set(null);
    this.snapshot = JSON.stringify({ e: copy, p: this.photos().map(p => [p.key, p.legende, p.alt]) });
  }

  protected patch(p: Partial<LabEvent>): void {
    this.event.update(e => (e ? { ...e, ...p } : e));
  }

  protected selectTab(t: Tab): void {
    this.tab.set(t);
  }

  protected onTabKey(e: KeyboardEvent, i: number): void {
    const n = TABS.length;
    const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    this.tab.set(TABS[next].key);
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>(`#tab-${TABS[next].key}`)?.focus());
  }

  protected setProgrammePdf(files: File[]): void {
    this.programmePdf.set(files[0] ?? null);
  }

  protected back(): void {
    if (this.dirty()) this.confirmLeave.set(true);
    else this.router.navigate(['/admin/evenements']);
  }

  protected leave(): void {
    this.confirmLeave.set(false);
    this.router.navigate(['/admin/evenements']);
  }

  protected save(): void {
    const e = this.event();
    if (!e || this.saving()) return;
    this.submitted.set(true);
    const errors = this.tabErrors();
    const first = TABS.find(t => errors[t.key] > 0);
    if (first) {
      this.tab.set(first.key);
      this.toast.error(`Onglet « ${first.label} » : ${errors[first.key]} point${errors[first.key] > 1 ? 's' : ''} à corriger.`);
      return;
    }
    const photos = this.photos();
    const coverPhoto = photos.find(p => p.url === e.imageUrl);
    const event: LabEvent = {
      ...e,
      imageUrl: coverPhoto?.file ? null : e.imageUrl,
      imageAlt: coverPhoto?.alt ?? e.imageAlt,
      galerie: photos.map((p, i) => ({
        id: p.id ?? 0, url: p.file ? '' : p.url, alt: p.alt.trim(), titre: p.titre.trim() || p.legende.trim(),
        annee: Number(partsOf(e.debut).date.slice(0, 4)) || null, legende: p.legende.trim() || null, ordre: i + 1,
      })),
    };
    const files = {
      image: coverPhoto?.file ?? null,
      pdf: this.programmePdf(),
      gallery: photos.flatMap(p => (p.file ? [p.file] : [])),
      attachments: this.attachments(),
    };
    const total = [files.image, files.pdf, ...files.gallery, ...files.attachments].reduce((n, f) => n + (f?.size ?? 0), 0);
    this.saving.set(true);
    this.upload.set(total ? { loaded: 0, total, startedAt: Date.now() } : null);
    this.service.saveWithProgress(event, files).subscribe({
      next: ev => {
        if (ev.type === HttpEventType.UploadProgress) this.upload.set({ loaded: ev.loaded, total: ev.total ?? total, startedAt: this.upload()?.startedAt ?? Date.now() });
        if (ev.type === HttpEventType.Response && ev.body) {
          this.saving.set(false);
          this.upload.set(null);
          this.submitted.set(false);
          this.fill(ev.body);
          this.toast.success(`Événement « ${ev.body.titre} » enregistré.`);
        }
      },
      error: err => {
        this.saving.set(false);
        this.upload.set(null);
        this.toast.error(httpErrorMessage(err, 'L’enregistrement a échoué. Vos modifications sont conservées : réessayez.'));
      },
    });
  }
}
