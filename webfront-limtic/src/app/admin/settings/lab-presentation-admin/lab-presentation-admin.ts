import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import {
  EMPTY_PRESENTATION, LabMilestone, LabPresentation, LabSection, LabSectionKey, LabTestimonial, LabWorkIcon, LabWorkItem,
} from '../../../models/lab.model';
import { LabService } from '../../../services/lab.service';
import { youtubeId } from '../../../laboratory/how-we-work/how-we-work';
import { Icon } from '../../../shared/icon/icon';
import { previewUrl } from '../../../shared/pending-uploads';
import { FileDropzone } from '../../ui/file-dropzone/file-dropzone';
import { SettingsSection } from '../settings-section/settings-section';
import { SETTINGS_TAB, SettingsTab } from '../settings-tab';

export const INTRO_MAX = 420;
const IMAGES = ['.jpg', '.jpeg', '.png', '.webp'];

export const WORK_ICONS: { value: LabWorkIcon; label: string }[] = [
  { value: 'layers', label: 'Axes / thèmes' },
  { value: 'cap', label: 'Formation, encadrement' },
  { value: 'users', label: 'Équipe, collaborations' },
  { value: 'award', label: 'Valorisation, distinctions' },
  { value: 'globe', label: 'International' },
  { value: 'book', label: 'Publications' },
  { value: 'flask', label: 'Projets, expérimentation' },
  { value: 'chart', label: 'Données, indicateurs' },
];

/**
 * Onglet « Le laboratoire » des paramètres : contenu de la page /laboratoire et du bloc « À propos »
 * de l'accueil (introduction, mission, vision, histoire, dates clés, vidéo, fonctionnement, témoignages).
 */
@Component({
  selector: 'app-lab-presentation-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FileDropzone, SettingsSection],
  templateUrl: './lab-presentation-admin.html',
  styleUrls: ['./lab-presentation-admin.css', './lab-presentation-lists.css'],
  providers: [{ provide: SETTINGS_TAB, useExisting: forwardRef(() => LabPresentationAdmin) }],
})
export class LabPresentationAdmin implements SettingsTab {
  private readonly service = inject(LabService);

  protected readonly max = INTRO_MAX;
  protected readonly images = IMAGES;
  protected readonly icons = WORK_ICONS;
  protected readonly sectionKeys: { key: LabSectionKey; label: string; help: string }[] = [
    { key: 'mission', label: 'Mission', help: 'Affichée sur l’accueil (bloc « À propos ») et sur la page du laboratoire.' },
    { key: 'vision', label: 'Vision', help: 'Deuxième section de la page du laboratoire, photos à droite.' },
    { key: 'histoire', label: 'Histoire', help: 'Suivie de la frise des dates clés.' },
  ];

  protected readonly loaded = signal(false);
  protected readonly draft = signal<LabPresentation>(structuredClone(EMPTY_PRESENTATION));
  private saved = JSON.stringify(EMPTY_PRESENTATION);
  private videoFile: File | null = null;
  protected readonly videoName = signal<string | null>(null);

  protected readonly errors = computed(() => {
    const p = this.draft();
    const e: Record<string, string> = {};
    if (p.introduction.length > INTRO_MAX) e['intro'] = `L’introduction dépasse ${INTRO_MAX} caractères.`;
    for (const { key, label } of this.sectionKeys) {
      const s = p.sections[key];
      if ((s.texte.trim() || s.points.some(x => x.trim())) && !s.titre.trim()) e[key] = `${label} : indiquez un titre.`;
      if (s.photos.some(ph => !ph.alt.trim())) e[`${key}-alt`] = `${label} : décrivez chaque photo (texte alternatif).`;
    }
    if (p.dates.some(d => !d.libelle.trim() || !Number.isInteger(d.annee) || d.annee < 1900 || d.annee > 2100)) e['dates'] = 'Chaque date clé doit avoir une année (1900 à 2100) et un libellé.';
    if (p.video?.type === 'YOUTUBE' && !youtubeId(p.video.url)) e['video'] = 'Lien YouTube non reconnu (youtube.com/watch?v=… ou youtu.be/…).';
    if (p.video?.type === 'FICHIER' && !p.video.url && !this.videoName()) e['video'] = 'Choisissez le fichier vidéo.';
    if (p.temoignages.some(t => !t.nom.trim() || !t.citation.trim())) e['temoignages'] = 'Chaque témoignage doit avoir un nom et une citation.';
    return e;
  });
  readonly valid = computed(() => Object.keys(this.errors()).length === 0);
  readonly dirty = computed(() => this.loaded() && (JSON.stringify(this.draft()) !== this.saved || !!this.videoName()));

  constructor() {
    this.service.adminPresentation().subscribe(p => {
      this.saved = JSON.stringify(p);
      this.draft.set(structuredClone(p));
      this.loaded.set(true);
    });
  }

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected checked(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected patch(change: Partial<LabPresentation>): void {
    this.draft.update(p => ({ ...p, ...change }));
  }

  // ── Mission, vision, histoire ──────────────────────────────────────
  protected setSection(key: LabSectionKey, change: Partial<LabSection>): void {
    this.draft.update(p => ({ ...p, sections: { ...p.sections, [key]: { ...p.sections[key], ...change } } }));
  }

  protected point(key: LabSectionKey, i: number): string {
    return this.draft().sections[key].points[i] ?? '';
  }

  protected setPoint(key: LabSectionKey, i: number, value: string): void {
    const points = [0, 1, 2, 3].map(j => (j === i ? value : this.point(key, j)));
    while (points.length && !points[points.length - 1].trim()) points.pop();
    this.setSection(key, { points });
  }

  protected addPhoto(key: LabSectionKey, files: File[]): void {
    const s = this.draft().sections[key];
    const added = files.slice(0, 2 - s.photos.length).map(f => ({ url: previewUrl(f), alt: '' }));
    this.setSection(key, { photos: [...s.photos, ...added] });
  }

  protected setAlt(key: LabSectionKey, i: number, alt: string): void {
    this.setSection(key, { photos: this.draft().sections[key].photos.map((p, j) => (j === i ? { ...p, alt } : p)) });
  }

  protected removePhoto(key: LabSectionKey, i: number): void {
    this.setSection(key, { photos: this.draft().sections[key].photos.filter((_, j) => j !== i) });
  }

  protected swapPhotos(key: LabSectionKey): void {
    this.setSection(key, { photos: [...this.draft().sections[key].photos].reverse() });
  }

  // ── Dates clés ─────────────────────────────────────────────────────
  protected setDate(i: number, change: Partial<LabMilestone>): void {
    this.patch({ dates: this.draft().dates.map((d, j) => (j === i ? { ...d, ...change } : d)) });
  }

  protected addDate(): void {
    const last = this.draft().dates.at(-1)?.annee;
    this.patch({ dates: [...this.draft().dates, { annee: last ? last + 1 : new Date().getFullYear(), libelle: '' }] });
  }

  protected moveDate(i: number, delta: -1 | 1): void {
    this.patch({ dates: this.moved(this.draft().dates, i, delta) });
  }

  protected removeDate(i: number): void {
    this.patch({ dates: this.draft().dates.filter((_, j) => j !== i) });
  }

  // ── Vidéo et fonctionnement ────────────────────────────────────────
  protected setVideoType(type: string): void {
    this.videoFile = null;
    this.videoName.set(null);
    this.patch({ video: type ? { type: type as 'FICHIER' | 'YOUTUBE', url: '', couverture: this.draft().video?.couverture ?? null } : null });
  }

  protected pickVideo(files: File[]): void {
    const f = files[0];
    if (!f || !this.draft().video) return;
    this.videoFile = f;
    this.videoName.set(f.name);
  }

  protected setCover(files: File[]): void {
    const v = this.draft().video;
    if (v && files[0]) this.patch({ video: { ...v, couverture: previewUrl(files[0]) } });
  }

  protected setWorkPhoto(files: File[]): void {
    if (files[0]) this.patch({ photoFonctionnement: { url: previewUrl(files[0]), alt: this.draft().photoFonctionnement?.alt ?? '' } });
  }

  protected setWork(i: number, change: Partial<LabWorkItem>): void {
    this.patch({ fonctionnement: this.draft().fonctionnement.map((w, j) => (j === i ? { ...w, ...change } : w)) });
  }

  protected addWork(): void {
    this.patch({ fonctionnement: [...this.draft().fonctionnement, { icone: 'layers', titre: '', texte: '' }] });
  }

  protected moveWork(i: number, delta: -1 | 1): void {
    this.patch({ fonctionnement: this.moved(this.draft().fonctionnement, i, delta) });
  }

  protected removeWork(i: number): void {
    this.patch({ fonctionnement: this.draft().fonctionnement.filter((_, j) => j !== i) });
  }

  // ── Témoignages ────────────────────────────────────────────────────
  protected setTestimonial(i: number, change: Partial<LabTestimonial>): void {
    this.patch({ temoignages: this.draft().temoignages.map((t, j) => (j === i ? { ...t, ...change } : t)) });
  }

  protected addTestimonial(): void {
    this.patch({ temoignages: [...this.draft().temoignages, { id: -Date.now(), nom: '', fonction: '', photoUrl: null, citation: '', accord: false }] });
  }

  protected setTestimonialPhoto(i: number, files: File[]): void {
    if (files[0]) this.setTestimonial(i, { photoUrl: previewUrl(files[0]) });
  }

  protected removeTestimonial(i: number): void {
    this.patch({ temoignages: this.draft().temoignages.filter((_, j) => j !== i) });
  }

  save(): Observable<void> {
    const p = this.draft();
    const clean: LabPresentation = {
      ...p,
      introduction: p.introduction.trim(),
      dates: [...p.dates].sort((a, b) => a.annee - b.annee),
      fonctionnement: p.fonctionnement.filter(w => w.titre.trim()),
    };
    return this.service.save(clean, this.videoFile).pipe(
      tap(saved => {
        this.saved = JSON.stringify(saved);
        this.draft.set(structuredClone(saved));
        this.videoFile = null;
        this.videoName.set(null);
      }),
      map(() => undefined),
    );
  }

  reset(): void {
    this.draft.set(JSON.parse(this.saved));
    this.videoFile = null;
    this.videoName.set(null);
  }

  private moved<T>(list: T[], i: number, delta: -1 | 1): T[] {
    const j = i + delta;
    if (j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  }
}
