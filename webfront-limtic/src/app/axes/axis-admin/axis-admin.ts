import {
  ChangeDetectionStrategy, Component, DestroyRef, PLATFORM_ID, computed, inject, signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { Icon } from '../../shared/icon/icon';
import { RichTextEditor } from '../../shared/rich-text-editor/rich-text-editor';
import { AxisService } from '../../services/axis.service';
import { ResearcherService } from '../../services/researcher.service';
import { AxisDetail, AxisSummary, AxisUpdate } from '../../models/axis.model';
import { ResearcherSummary } from '../../models/researcher.model';
import { collator } from '../../researchers/researcher-labels';
import { statementParts } from '../axis-ambition/axis-ambition';
import { ADMIN_SHELL } from '../../admin/core/admin-shell';

interface ThemeDraft { key: number; slug: string; intitule: string; description: string; motsCles: string }
interface GalleryDraft {
  key: number; id: number | null; url: string; file: File | null;
  titre: string; annee: string; legende: string; alt: string;
}

const DESCRIPTION_MAX = 240;
const IMAGE_MAX_BYTES = 4 * 1024 * 1024;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function slugify(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function swap<T>(items: T[], i: number, delta: number): T[] {
  const j = i + delta;
  if (j < 0 || j >= items.length) return items;
  const copy = [...items];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
}

const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

/** Administration « Axes de recherche » (/admin/axes) : contenu public de chaque axe. */
@Component({
  selector: 'app-axis-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, Icon, RichTextEditor],
  templateUrl: './axis-admin.html',
  styleUrls: [
    '../../director/director-admin/director-admin.css',
    '../../director/director-admin/director-admin-career.css',
    './axis-admin.css',
  ],
})
export class AxisAdmin {
  protected readonly inShell = inject(ADMIN_SHELL, { optional: true }) ?? false;
  private readonly service = inject(AxisService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly descriptionMax = DESCRIPTION_MAX;
  protected readonly axes = signal<AxisSummary[]>([]);
  protected readonly researchers = toSignal(
    inject(ResearcherService).list().pipe(catchError(() => of([] as ResearcherSummary[]))),
    { initialValue: [] as ResearcherSummary[] },
  );
  protected readonly sortedResearchers = computed(() =>
    [...this.researchers()].sort((a, b) => collator.compare(a.nom, b.nom)));

  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);
  protected readonly message = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);
  protected readonly current = signal<AxisDetail | null>(null);

  // ── Formulaire ─────────────────────────────────────────────────────
  protected readonly nom = signal('');
  protected readonly acronyme = signal('');
  protected readonly slug = signal('');
  protected readonly description = signal('');
  protected readonly presentation = signal('');
  protected readonly initialPresentation = signal('');
  protected readonly phrase = signal('');
  protected readonly motsForts = signal('');
  protected readonly responsables = signal<string[]>([]);
  protected readonly membres = signal<string[]>([]);
  protected readonly themes = signal<ThemeDraft[]>([]);
  protected readonly gallery = signal<GalleryDraft[]>([]);
  protected readonly mainFile = signal<File | null>(null);
  protected readonly secondFile = signal<File | null>(null);
  protected readonly mainUrl = signal<string | null>(null);
  protected readonly secondUrl = signal<string | null>(null);
  private removeMain = false;
  private removeSecond = false;
  private nextKey = 1;

  protected readonly phrasePreview = computed(() =>
    this.phrase().trim() ? statementParts({ texte: this.phrase(), motsEnValeur: list(this.motsForts()) }) : []);
  protected readonly missingMarks = computed(() =>
    list(this.motsForts()).filter(m => !this.phrase().includes(m)));
  protected readonly errors = computed(() => {
    const e: string[] = [];
    if (!this.nom().trim()) e.push('Indiquez le nom de l’axe.');
    if (!SLUG.test(this.slug())) e.push('Le slug ne doit contenir que des minuscules, des chiffres et des tirets.');
    if (!this.description().trim()) e.push('Indiquez une description courte.');
    if (this.description().length > DESCRIPTION_MAX) e.push(`La description courte dépasse ${DESCRIPTION_MAX} caractères.`);
    if (!this.responsables().length) e.push('Choisissez au moins un responsable.');
    if (this.themes().some(t => !t.intitule.trim())) e.push('Chaque sous-thème doit avoir un intitulé.');
    if (this.gallery().some(g => !g.alt.trim())) e.push('Chaque photo de la galerie doit avoir un texte alternatif.');
    if (this.missingMarks().length) e.push('Les mots à mettre en valeur doivent figurer tels quels dans la phrase forte.');
    return e;
  });

  constructor() {
    inject(Title).setTitle('Axes de recherche — Administration LIMTIC');
    this.service.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: d => {
        this.axes.set(d.axes);
        if (d.axes[0]) this.select(d.axes[0].slug);
        else this.loading.set(false);
      },
      error: () => { this.loading.set(false); this.loadError.set(true); },
    });
    this.destroyRef.onDestroy(() => this.revokeAll());
  }

  protected select(slug: string): void {
    this.loading.set(true);
    this.message.set(null);
    forkJoin({ axis: this.service.get(slug), members: this.service.members(slug, 'chercheurs') })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ axis, members }) => { this.fill(axis, members.map(m => m.slug)); this.loading.set(false); },
        error: () => { this.loading.set(false); this.loadError.set(true); },
      });
  }

  private fill(a: AxisDetail, members: string[]): void {
    this.revokeAll();
    this.current.set(a);
    this.nom.set(a.nom);
    this.acronyme.set(a.acronyme ?? '');
    this.slug.set(a.slug);
    this.description.set(a.description);
    this.presentation.set(a.presentation ?? '');
    this.initialPresentation.set(a.presentation ?? '');
    this.phrase.set(a.phraseForte?.texte ?? '');
    this.motsForts.set(a.phraseForte?.motsEnValeur.join(', ') ?? '');
    this.responsables.set(a.responsables.map(r => r.slug));
    this.membres.set(members);
    this.themes.set([...a.sousThemes].sort((x, y) => x.ordre - y.ordre).map(t => ({
      key: this.nextKey++, slug: t.slug, intitule: t.intitule, description: t.description, motsCles: t.motsCles.join(', '),
    })));
    this.gallery.set([...a.galerie].sort((x, y) => x.ordre - y.ordre).map(g => ({
      key: this.nextKey++, id: g.id, url: g.url, file: null, titre: g.titre, annee: g.annee ? String(g.annee) : '',
      legende: g.legende ?? '', alt: g.alt,
    })));
    this.mainFile.set(null);
    this.secondFile.set(null);
    this.mainUrl.set(a.imagePrincipale?.url ?? null);
    this.secondUrl.set(a.imageSecondaire?.url ?? null);
    this.removeMain = this.removeSecond = false;
  }

  protected setNom(value: string): void {
    const auto = this.slug() === slugify(this.nom());
    this.nom.set(value);
    if (auto) this.slug.set(slugify(value));
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  // ── Personnes ──────────────────────────────────────────────────────
  protected toggle(listName: 'responsables' | 'membres', slug: string, checked: boolean): void {
    const target = listName === 'responsables' ? this.responsables : this.membres;
    target.update(l => (checked ? [...new Set([...l, slug])] : l.filter(s => s !== slug)));
    // un responsable est toujours membre de l'axe
    if (listName === 'responsables' && checked) this.membres.update(l => [...new Set([...l, slug])]);
  }

  // ── Sous-thèmes ────────────────────────────────────────────────────
  protected addTheme(): void {
    this.themes.update(l => [...l, { key: this.nextKey++, slug: '', intitule: '', description: '', motsCles: '' }]);
  }

  protected updateTheme(i: number, patch: Partial<ThemeDraft>): void {
    this.themes.update(l => l.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  }

  protected removeTheme(i: number): void {
    this.themes.update(l => l.filter((_, j) => j !== i));
  }

  protected moveTheme(i: number, delta: number): void {
    this.themes.update(l => swap(l, i, delta));
  }

  // ── Images ─────────────────────────────────────────────────────────
  protected pickImage(kind: 'main' | 'second', input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.checkImage(file)) return;
    const url = this.isBrowser ? URL.createObjectURL(file) : null;
    if (kind === 'main') { this.revoke(this.mainUrl()); this.mainFile.set(file); this.mainUrl.set(url); this.removeMain = false; }
    else { this.revoke(this.secondUrl()); this.secondFile.set(file); this.secondUrl.set(url); this.removeSecond = false; }
  }

  protected clearImage(kind: 'main' | 'second'): void {
    if (kind === 'main') { this.revoke(this.mainUrl()); this.mainFile.set(null); this.mainUrl.set(null); this.removeMain = true; }
    else { this.revoke(this.secondUrl()); this.secondFile.set(null); this.secondUrl.set(null); this.removeSecond = true; }
  }

  protected addPhotos(input: HTMLInputElement): void {
    const files = [...(input.files ?? [])].filter(f => this.checkImage(f));
    input.value = '';
    this.gallery.update(l => [...l, ...files.map(file => ({
      key: this.nextKey++, id: null, file, url: this.isBrowser ? URL.createObjectURL(file) : '',
      titre: '', annee: '', legende: '', alt: '',
    }))]);
  }

  protected updatePhoto(i: number, patch: Partial<GalleryDraft>): void {
    this.gallery.update(l => l.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  }

  protected movePhoto(i: number, delta: number): void {
    this.gallery.update(l => swap(l, i, delta));
  }

  protected removePhoto(i: number): void {
    this.revoke(this.gallery()[i]?.url ?? null);
    this.gallery.update(l => l.filter((_, j) => j !== i));
  }

  private checkImage(file: File): boolean {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      this.message.set({ kind: 'error', text: `${file.name} : formats acceptés JPEG, PNG ou WebP.` });
      return false;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      this.message.set({ kind: 'error', text: `${file.name} dépasse 4 Mo.` });
      return false;
    }
    return true;
  }

  private revoke(url: string | null): void {
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
  }

  private revokeAll(): void {
    for (const u of [this.mainUrl(), this.secondUrl(), ...this.gallery().map(g => g.url)]) this.revoke(u);
  }

  // ── Enregistrement ─────────────────────────────────────────────────
  protected save(): void {
    const axis = this.current();
    if (!axis || this.saving()) return;
    if (this.errors().length) {
      this.message.set({ kind: 'error', text: 'Corrigez les points signalés avant d’enregistrer.' });
      return;
    }
    const update: AxisUpdate = {
      nom: this.nom().trim(),
      acronyme: this.acronyme().trim() || null,
      slug: this.slug(),
      description: this.description().trim(),
      presentation: this.presentation(),
      phraseForte: this.phrase().trim() ? { texte: this.phrase().trim(), motsEnValeur: list(this.motsForts()) } : null,
      responsables: this.responsables(),
      membres: this.membres(),
      sousThemes: this.themes().map((t, i) => ({
        slug: t.slug || slugify(t.intitule), intitule: t.intitule.trim(), description: t.description.trim(),
        motsCles: list(t.motsCles), ordre: i + 1,
      })),
      galerie: this.gallery().map((g, i) => ({
        id: g.id, titre: g.titre.trim(), annee: g.annee ? Number(g.annee) : null, legende: g.legende.trim() || null,
        alt: g.alt.trim(), ordre: i + 1,
      })),
      supprimerImagePrincipale: this.removeMain,
      supprimerImageSecondaire: this.removeSecond,
    };
    this.saving.set(true);
    this.service.save(axis, update, {
      main: this.mainFile(), second: this.secondFile(),
      gallery: this.gallery().flatMap(g => (g.file ? [g.file] : [])),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.saving.set(false);
        this.current.set(saved);
        this.axes.update(l => l.map(a => (a.id === saved.id ? { ...a, nom: saved.nom, slug: saved.slug } : a)));
        this.message.set({ kind: 'ok', text: 'Axe enregistré.' });
      },
      error: () => {
        this.saving.set(false);
        this.message.set({ kind: 'error', text: 'L’enregistrement a échoué. Réessayez dans un instant.' });
      },
    });
  }
}
