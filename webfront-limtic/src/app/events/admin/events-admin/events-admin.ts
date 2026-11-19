import { ChangeDetectionStrategy, Component, DestroyRef, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

import { Navbar } from '../../../navbar/navbar';
import { Icon } from '../../../shared/icon/icon';
import { RichTextEditor } from '../../../shared/rich-text-editor/rich-text-editor';
import { EventService } from '../../../services/event.service';
import { AxisService } from '../../../services/axis.service';
import { ResearcherService } from '../../../services/researcher.service';
import { EventSpeaker, EventType, LabEvent, ScheduleDay } from '../../../models/event.model';
import { ResearchAxis, ResearcherSummary } from '../../../models/researcher.model';
import { STATUS_LABEL, TYPE_LABEL, statusOf } from '../../event-dates';
import { EVENT_TYPES } from '../../event-filter-state';
import { ADMIN_SHELL } from '../../../admin/core/admin-shell';

interface PhotoDraft { key: number; id: number | null; url: string; file: File | null; titre: string; legende: string; alt: string }

const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function swap<T>(items: T[], i: number, j: number): T[] {
  if (j < 0 || j >= items.length) return items;
  const copy = [...items];
  const [moved] = copy.splice(i, 1);
  copy.splice(j, 0, moved);
  return copy;
}

/** « 2026-10-31T09:00:00+01:00 » ⇄ champ datetime-local « 2026-10-31T09:00 » (heure de Tunis). */
const toLocal = (iso: string) => (iso ? iso.slice(0, 16) : '');
const toIso = (local: string) => (local ? `${local}:00+01:00` : '');

function blank(): LabEvent {
  return {
    id: 0, slug: '', titre: '', type: 'SEMINAIRE', resume: '', debut: '', fin: '', lieu: null, imageUrl: null, imageAlt: '',
    axe: null, organiseParLabo: true, description: '', lienInscription: null, intervenants: [], programme: [],
    programmePdf: null, galerie: [], organisateurs: ['LIMTIC'], contact: null, coordonnees: null,
  };
}

/** Administration des événements (/admin/evenements). Le statut se calcule à partir des dates. */
@Component({
  selector: 'app-events-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, Icon, RichTextEditor],
  templateUrl: './events-admin.html',
  styleUrls: [
    '../../../director/director-admin/director-admin.css',
    '../../../director/director-admin/director-admin-career.css',
    '../../../axes/axis-admin/axis-admin.css',
    './events-admin.css',
  ],
})
export class EventsAdmin {
  protected readonly inShell = inject(ADMIN_SHELL, { optional: true }) ?? false;
  private readonly service = inject(EventService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly types = EVENT_TYPES;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly statusLabel = STATUS_LABEL;

  protected readonly events = signal<LabEvent[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly message = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);
  protected readonly draft = signal<LabEvent>(blank());
  protected readonly initialDescription = signal('');
  protected readonly photos = signal<PhotoDraft[]>([]);
  protected readonly imageFile = signal<File | null>(null);
  protected readonly pdfFile = signal<File | null>(null);
  protected readonly dragIndex = signal<number | null>(null);
  private nextKey = 1;

  protected readonly axes = toSignal(
    inject(AxisService).list().pipe(map(d => d.axes.map(a => ({ slug: a.slug, nom: a.nom }) as ResearchAxis)), catchError(() => of([]))),
    { initialValue: [] as ResearchAxis[] },
  );
  protected readonly researchers = toSignal(inject(ResearcherService).list().pipe(catchError(() => of([] as ResearcherSummary[]))),
    { initialValue: [] as ResearcherSummary[] });

  protected readonly status = computed(() => {
    const d = this.draft();
    return d.debut && d.fin ? STATUS_LABEL[statusOf(d, new Date())] : '—';
  });
  protected readonly errors = computed(() => {
    const d = this.draft();
    const e: string[] = [];
    if (!d.titre.trim()) e.push('Indiquez le titre.');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug)) e.push('Le slug ne doit contenir que des minuscules, des chiffres et des tirets.');
    if (!d.debut || !d.fin) e.push('Indiquez les dates et heures de début et de fin.');
    else if (d.fin < d.debut) e.push('La fin doit être postérieure au début.');
    if (!d.resume.trim()) e.push('Indiquez un résumé.');
    if (d.lienInscription && !/^https?:\/\//.test(d.lienInscription)) e.push('Le lien d’inscription doit commencer par https://.');
    if (this.photos().some(p => !p.alt.trim())) e.push('Chaque photo doit avoir un texte alternatif.');
    if (d.programme.some(day => day.creneaux.some(s => !s.titre.trim() || !s.debut || !s.fin))) e.push('Chaque créneau doit avoir un horaire et un titre.');
    return e;
  });

  protected readonly toLocal = toLocal;

  constructor() {
    inject(Title).setTitle('Événements — Administration LIMTIC');
    this.service.adminList().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.events.set([...list].sort((a, b) => b.debut.localeCompare(a.debut)));
        this.loading.set(false);
        if (list[0]) this.edit(this.events()[0]);
      },
      error: () => {
        this.loading.set(false);
        this.message.set({ kind: 'error', text: 'Les événements n’ont pas pu être chargés.' });
      },
    });
    this.destroyRef.onDestroy(() => this.revokeAll());
  }

  protected edit(e: LabEvent | null): void {
    this.revokeAll();
    const d = e ? structuredClone(e) : blank();
    this.draft.set(d);
    this.initialDescription.set(d.description ?? '');
    this.photos.set([...d.galerie].sort((a, b) => a.ordre - b.ordre).map(g => ({
      key: this.nextKey++, id: g.id, url: g.url, file: null, titre: g.titre, legende: g.legende ?? '', alt: g.alt,
    })));
    this.imageFile.set(null);
    this.pdfFile.set(null);
    this.message.set(null);
  }

  protected select(id: string): void {
    this.edit(id === 'new' ? null : this.events().find(e => String(e.id) === id) ?? null);
  }

  protected patch(p: Partial<LabEvent>): void {
    this.draft.update(d => ({ ...d, ...p }));
  }

  protected setTitle(titre: string): void {
    const d = this.draft();
    const auto = !d.slug || d.slug === slugify(d.titre);
    this.patch({ titre, ...(auto ? { slug: slugify(titre) } : {}) });
  }

  protected setDate(which: 'debut' | 'fin', local: string): void {
    this.patch({ [which]: toIso(local) });
  }

  protected setAxis(slug: string): void {
    this.patch({ axe: this.axes().find(a => a.slug === slug) ?? null });
  }

  protected value(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  // ── Intervenants ───────────────────────────────────────────────────
  protected addSpeaker(): void {
    this.patch({ intervenants: [...this.draft().intervenants, { prenom: '', nom: '', fonction: null, etablissement: null, photoUrl: null, slug: null, intervention: null }] });
  }

  protected updateSpeaker(i: number, p: Partial<EventSpeaker>): void {
    this.patch({ intervenants: this.draft().intervenants.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  }

  /** Un membre du LIMTIC choisi dans la liste remplit nom et prénom. */
  protected pickResearcher(i: number, slug: string): void {
    const r = this.researchers().find(x => x.slug === slug);
    this.updateSpeaker(i, r ? { slug, prenom: r.prenom, nom: r.nom, etablissement: r.etablissement } : { slug: null });
  }

  protected removeSpeaker(i: number): void {
    this.patch({ intervenants: this.draft().intervenants.filter((_, j) => j !== i) });
  }

  // ── Programme ──────────────────────────────────────────────────────
  protected addDay(): void {
    const days = this.draft().programme;
    const date = days.length ? '' : this.draft().debut.slice(0, 10);
    this.patch({ programme: [...days, { date, creneaux: [] }] });
  }

  protected updateDay(i: number, p: Partial<ScheduleDay>): void {
    this.patch({ programme: this.draft().programme.map((d, j) => (j === i ? { ...d, ...p } : d)) });
  }

  protected removeDay(i: number): void {
    this.patch({ programme: this.draft().programme.filter((_, j) => j !== i) });
  }

  protected addSlot(day: number): void {
    const d = this.draft().programme[day];
    this.updateDay(day, { creneaux: [...d.creneaux, { debut: '', fin: '', titre: '', description: null, intervenant: null }] });
  }

  protected updateSlot(day: number, i: number, p: Record<string, string | null>): void {
    const d = this.draft().programme[day];
    this.updateDay(day, { creneaux: d.creneaux.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  }

  protected moveSlot(day: number, i: number, delta: number): void {
    const d = this.draft().programme[day];
    this.updateDay(day, { creneaux: swap(d.creneaux, i, i + delta) });
  }

  protected removeSlot(day: number, i: number): void {
    const d = this.draft().programme[day];
    this.updateDay(day, { creneaux: d.creneaux.filter((_, j) => j !== i) });
  }

  // ── Fichiers et galerie ────────────────────────────────────────────
  protected pickFile(kind: 'image' | 'pdf', input: HTMLInputElement): void {
    const f = input.files?.[0] ?? null;
    input.value = '';
    if (!f) return;
    if (kind === 'pdf' && f.type !== 'application/pdf') { this.message.set({ kind: 'error', text: 'Le programme doit être un fichier PDF.' }); return; }
    if (kind === 'image' && !/^image\/(jpeg|png|webp)$/.test(f.type)) { this.message.set({ kind: 'error', text: 'Image : JPEG, PNG ou WebP.' }); return; }
    (kind === 'image' ? this.imageFile : this.pdfFile).set(f);
  }

  protected addPhotos(input: HTMLInputElement): void {
    const files = [...(input.files ?? [])].filter(f => /^image\/(jpeg|png|webp)$/.test(f.type));
    input.value = '';
    this.photos.update(l => [...l, ...files.map(file => ({
      key: this.nextKey++, id: null, file, url: this.isBrowser ? URL.createObjectURL(file) : '', titre: '', legende: '', alt: '',
    }))]);
  }

  protected updatePhoto(i: number, p: Partial<PhotoDraft>): void {
    this.photos.update(l => l.map((x, j) => (j === i ? { ...x, ...p } : x)));
  }

  protected movePhoto(i: number, j: number): void {
    this.photos.update(l => swap(l, i, j));
  }

  protected removePhoto(i: number): void {
    const url = this.photos()[i]?.url;
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    this.photos.update(l => l.filter((_, j) => j !== i));
  }

  /** Glisser-déposer pour réordonner (les boutons ↑ ↓ restent disponibles au clavier). */
  protected onDrop(event: DragEvent, target: number): void {
    event.preventDefault();
    const from = this.dragIndex();
    if (from !== null && from !== target) this.movePhoto(from, target);
    this.dragIndex.set(null);
  }

  private revokeAll(): void {
    for (const p of this.photos()) if (p.url.startsWith('blob:')) URL.revokeObjectURL(p.url);
  }

  // ── Enregistrement ─────────────────────────────────────────────────
  protected save(): void {
    if (this.saving()) return;
    if (this.errors().length) { this.message.set({ kind: 'error', text: 'Corrigez les points signalés avant d’enregistrer.' }); return; }
    const d = this.draft();
    const event: LabEvent = {
      ...d,
      galerie: this.photos().map((p, i) => ({
        id: p.id ?? 0, url: p.file ? '' : p.url, alt: p.alt.trim(), titre: p.titre.trim(), annee: Number(d.debut.slice(0, 4)),
        legende: p.legende.trim() || null, ordre: i + 1,
      })),
    };
    this.saving.set(true);
    this.service.save(event, { image: this.imageFile(), pdf: this.pdfFile(), gallery: this.photos().flatMap(p => (p.file ? [p.file] : [])) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.saving.set(false);
          this.events.update(l => (l.some(e => e.id === saved.id) ? l.map(e => (e.id === saved.id ? saved : e)) : [saved, ...l]));
          this.draft.set(structuredClone(saved));
          this.message.set({ kind: 'ok', text: 'Événement enregistré.' });
        },
        error: () => {
          this.saving.set(false);
          this.message.set({ kind: 'error', text: 'L’enregistrement a échoué. Réessayez dans un instant.' });
        },
      });
  }
}
