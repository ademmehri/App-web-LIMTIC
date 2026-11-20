import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { EventSpeaker, EventType, LabEvent } from '../../../models/event.model';
import { ResearchAxis } from '../../../models/researcher.model';
import { TYPE_LABEL } from '../../../events/event-dates';
import { EVENT_TYPES } from '../../../events/event-filter-state';
import { Icon } from '../../../shared/icon/icon';
import { RichTextEditor } from '../../../shared/rich-text-editor/rich-text-editor';
import { Avatar } from '../../ui/avatar/avatar';
import { FileDropzone, formatSize } from '../../ui/file-dropzone/file-dropzone';
import { PersonPicker, PickOption } from '../../ui/person-picker/person-picker';
import { addMinutes, eventSummary, minutesBetween, partsOf, slugify, toIso } from '../event-time';

export interface UploadState {
  loaded: number;
  total: number;
  startedAt: number;
}

const DURATIONS = [30, 60, 90, 120, 180, 240, 360, 480];
const VISIBLE_SPEAKERS = 4;

/**
 * Informations d'un événement. Version courte (panneau « Créer un événement ») ou
 * complète (`full`, onglet Informations de l'éditeur). Le parent garde l'événement
 * et reçoit chaque modification par `changed`.
 */
@Component({
  selector: 'app-event-quick-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, PersonPicker, FileDropzone, RichTextEditor],
  templateUrl: './event-quick-form.html',
  styleUrls: ['./event-quick-form.css', './event-quick-form-files.css'],
})
export class EventQuickForm {
  readonly formId = input.required<string>();
  readonly event = input.required<LabEvent>();
  readonly full = input(false);
  readonly axes = input<ResearchAxis[]>([]);
  readonly people = input<PickOption[]>([]);
  /** Lieux déjà utilisés par le laboratoire (bouton « Choisir une salle »). */
  readonly rooms = input<string[]>([]);
  readonly files = input<File[]>([]);
  readonly upload = input<UploadState | null>(null);
  readonly submitted = input(false);

  readonly changed = output<LabEvent>();
  readonly filesChange = output<File[]>();
  readonly submitForm = output<void>();

  protected readonly types = EVENT_TYPES;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly durations = DURATIONS;
  protected readonly formatSize = formatSize;
  protected readonly durationLabel = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`);

  protected readonly showDescription = signal(false);
  protected readonly showRooms = signal(false);
  protected readonly allSpeakers = signal(false);
  protected readonly external = signal(false);
  protected readonly ext = signal({ prenom: '', nom: '', etablissement: '' });
  protected readonly multiDayChoice = signal<boolean | null>(null);

  protected readonly start = computed(() => partsOf(this.event().debut));
  protected readonly end = computed(() => partsOf(this.event().fin));
  protected readonly duration = computed(() => minutesBetween(this.event().debut, this.event().fin));
  protected readonly multiDay = computed(() => this.multiDayChoice()
    ?? (!!this.event().debut && (this.start().date !== this.end().date || !DURATIONS.includes(this.duration()))));
  protected readonly summary = computed(() => eventSummary(this.event().debut, this.event().fin));
  protected readonly descriptionOpen = computed(() => this.full() || this.showDescription() || !!this.event().description);

  protected readonly speakers = computed(() => this.event().intervenants);
  protected readonly shownSpeakers = computed(() => (this.allSpeakers() ? this.speakers() : this.speakers().slice(0, VISIBLE_SPEAKERS)));
  protected readonly hiddenCount = computed(() => Math.max(0, this.speakers().length - VISIBLE_SPEAKERS));
  protected readonly availablePeople = computed(() => {
    const taken = new Set(this.speakers().map(s => s.slug));
    return this.people().filter(p => !taken.has(p.key));
  });

  /** Progression par fichier, dans l'ordre d'envoi, à partir des octets transmis. */
  protected readonly fileStates = computed(() => {
    const up = this.upload();
    let offset = 0;
    return this.files().map(f => {
      const start = offset;
      offset += f.size;
      if (!up) return { file: f, pct: null as number | null, done: false };
      const pct = Math.max(0, Math.min(100, Math.round(((up.loaded - start) / (f.size || 1)) * 100)));
      return { file: f, pct, done: up.loaded >= offset };
    });
  });
  protected readonly remaining = computed(() => {
    const up = this.upload();
    if (!up || !up.loaded || up.loaded >= up.total) return '';
    const elapsed = (Date.now() - up.startedAt) / 1000;
    const secs = Math.ceil(((up.total - up.loaded) / up.loaded) * elapsed);
    return secs < 60 ? `environ ${Math.max(1, secs)} s restantes` : `environ ${Math.ceil(secs / 60)} min restantes`;
  });

  readonly errors = computed<Record<string, string>>(() => {
    const e = this.event();
    const out: Record<string, string> = {};
    if (!e.titre.trim()) out['titre'] = 'Indiquez le nom de l’événement.';
    if (!e.debut) out['date'] = 'Indiquez la date et l’heure de début.';
    else if (!e.fin || e.fin <= e.debut) out['fin'] = 'La fin doit être postérieure au début.';
    if (this.full()) {
      if (!e.resume.trim()) out['resume'] = 'Indiquez un résumé (affiché dans les listes et sur l’accueil).';
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.slug)) out['slug'] = 'Minuscules, chiffres et tirets uniquement.';
      if (e.lienInscription && !/^https?:\/\//.test(e.lienInscription)) out['lien'] = 'Le lien doit commencer par https://.';
    }
    return out;
  });

  protected err(key: string): string | null {
    return this.submitted() ? this.errors()[key] ?? null : null;
  }

  protected patch(p: Partial<LabEvent>): void {
    this.changed.emit({ ...this.event(), ...p });
  }

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected setTitle(titre: string): void {
    const e = this.event();
    const auto = !e.slug || e.slug === slugify(e.titre);
    this.patch({ titre, ...(auto ? { slug: slugify(titre) } : {}) });
  }

  protected setStart(date: string, time: string): void {
    const debut = toIso(date, time || '09:00');
    const keep = this.event().debut && this.event().fin ? Math.max(30, this.duration()) : 120;
    this.patch({ debut, fin: date ? addMinutes(debut, keep) : '' });
  }

  protected setDuration(value: string): void {
    if (value === 'multi') { this.multiDayChoice.set(true); return; }
    this.multiDayChoice.set(false);
    this.patch({ fin: addMinutes(this.event().debut, Number(value)) });
  }

  protected setEnd(date: string, time: string): void {
    this.patch({ fin: toIso(date, time || '17:00') });
  }

  protected setType(t: string): void {
    this.patch({ type: t as EventType });
  }

  protected setAxis(slug: string): void {
    this.patch({ axe: this.axes().find(a => a.slug === slug) ?? null });
  }

  protected pickRoom(room: string): void {
    this.patch({ lieu: room });
    this.showRooms.set(false);
  }

  // ── Intervenants ───────────────────────────────────────────────────
  protected addInternal(keys: string[]): void {
    const p = this.people().find(x => x.key === keys[0]);
    if (!p) return;
    const [prenom, ...rest] = p.name.split(' ');
    const s: EventSpeaker = { prenom, nom: rest.join(' '), fonction: null, etablissement: 'LIMTIC', photoUrl: p.photo ?? null, slug: p.key, intervention: null };
    this.patch({ intervenants: [...this.speakers(), s] });
  }

  protected setExt(field: 'prenom' | 'nom' | 'etablissement', value: string): void {
    this.ext.update(e => ({ ...e, [field]: value }));
  }

  protected addExternal(): void {
    const e = this.ext();
    if (!e.prenom.trim() || !e.nom.trim()) return;
    const s: EventSpeaker = { prenom: e.prenom.trim(), nom: e.nom.trim(), fonction: null, etablissement: e.etablissement.trim() || null, photoUrl: null, slug: null, intervention: null };
    this.patch({ intervenants: [...this.speakers(), s] });
    this.ext.set({ prenom: '', nom: '', etablissement: '' });
    this.external.set(false);
  }

  protected removeSpeaker(s: EventSpeaker): void {
    this.patch({ intervenants: this.speakers().filter(x => x !== s) });
  }

  protected speakerName(s: EventSpeaker): string {
    return `${s.prenom} ${s.nom}`.trim();
  }

  // ── Pièces jointes ─────────────────────────────────────────────────
  protected addFiles(list: File[]): void {
    const known = new Set(this.files().map(f => `${f.name}:${f.size}`));
    this.filesChange.emit([...this.files(), ...list.filter(f => !known.has(`${f.name}:${f.size}`))]);
  }

  protected removeFile(f: File): void {
    this.filesChange.emit(this.files().filter(x => x !== f));
  }

  protected removeStored(id: number): void {
    this.patch({ piecesJointes: (this.event().piecesJointes ?? []).filter(a => a.id !== id) });
  }

  protected onSubmit(e: Event): void {
    e.preventDefault();
    this.submitForm.emit();
  }
}
