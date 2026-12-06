import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, computed, effect, inject, input, output, signal,
  untracked, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { Icon } from '../../../shared/icon/icon';
import { RichTextEditor } from '../../../shared/rich-text-editor/rich-text-editor';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { NewsService } from '../../../services/news.service';
import { IaAssistant, NewsDraft as IaNewsDraft } from '../../../services/ia-assistant.service';
import { idFromSlug } from '../../../services/api/api-helpers';
import {
  NewsAxis, NewsCategory, NewsDraft, NewsItem, NewsLinkOption, NewsLinkType, NewsStatus, NewsSummary,
} from '../../../models/news.model';
import { NewsCard } from '../../../news/news-card/news-card';
import { NewsProse } from '../../../news/news-prose/news-prose';
import { LEAD_MAX, LINK_LABEL, TITLE_MAX, blankDraft, dateTime, draftOf, leadFrom, slugify } from '../../../news/news-utils';
import { readingMinutes } from '../../../news/news-rich-text';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { FileDropzone } from '../../ui/file-dropzone/file-dropzone';
import { PersonPicker, PickOption } from '../../ui/person-picker/person-picker';
import { NewsLinkPicker } from '../news-link-picker/news-link-picker';
import { FIELD_ORDER, NewsField, newsErrors } from '../news-validation';

type Choice = 'BROUILLON' | 'PUBLIEE' | 'PROGRAMMEE';

const AUTOSAVE_MS = 800;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const LINK_TYPES: NewsLinkType[] = ['PUBLICATION', 'PROJET', 'EVENEMENT', 'CHERCHEUR'];

interface Autosaved { at: string; draft: NewsDraft }

/**
 * Formulaire d'une actualité dans le panneau latéral (720 px, plein écran sur mobile) :
 * contenu, image, liens, publication, aperçu. Brouillon sauvegardé automatiquement dans ce
 * navigateur ; confirmation à la fermeture si des modifications ne sont pas enregistrées.
 */
@Component({
  selector: 'app-news-form-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RichTextEditor, NewsCard, NewsProse, SidePanel, FileDropzone, PersonPicker, NewsLinkPicker],
  templateUrl: './news-form-panel.html',
  styleUrls: ['./news-form-panel.css', './news-form-preview.css'],
})
export class NewsFormPanel {
  private readonly service = inject(NewsService);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly side = viewChild.required(SidePanel);

  /** Actualité modifiée ; `null` pour une création. */
  readonly item = input<NewsItem | null>(null);
  readonly categories = input.required<NewsCategory[]>();
  readonly axes = input<NewsAxis[]>([]);
  readonly people = input<PickOption[]>([]);
  readonly staff = input(false);
  /** Fiche chercheur du compte connecté (auteur par défaut). */
  readonly me = input<string | null>(null);
  readonly meName = input('');
  /** Ouvre directement l'aperçu (actualité non publiée, « Aperçu » depuis la grille). */
  readonly openPreview = input(false);

  readonly saved = output<NewsItem>();
  readonly closed = output<void>();

  protected readonly rich = this.service.richFields;
  protected readonly id = 'news-form';
  protected readonly titleMax = TITLE_MAX;
  protected readonly leadMax = LEAD_MAX;
  protected readonly linkTypes = LINK_TYPES;
  protected readonly linkLabel = LINK_LABEL;
  protected readonly imageTypes = IMAGE_TYPES;

  protected readonly draft = signal<NewsDraft>(blankDraft());
  private readonly initial = signal('');
  protected readonly slugEdited = signal(false);
  protected readonly imageFile = signal<File | null>(null);
  protected readonly imagePreview = signal<string | null>(null);
  protected readonly submitted = signal<'draft' | 'publish' | null>(null);
  protected readonly busy = signal(false);
  protected readonly preview = signal(false);
  protected readonly restore = signal<Autosaved | null>(null);
  protected readonly linkType = signal<NewsLinkType | ''>('');

  // ── Brouillon rédigé par l'IA à partir d'une publication ou d'un événement (point 5) ──
  private readonly ia = inject(IaAssistant);
  protected readonly iaOn = this.ia.available;
  protected readonly iaSource = signal<'PUBLICATION' | 'EVENEMENT' | ''>('');
  protected readonly iaRef = signal('');
  protected readonly iaBusy = signal(false);
  protected readonly iaDraft = signal<IaNewsDraft | null>(null);
  private readonly iaOptions = toSignal(
    toObservable(this.iaSource).pipe(switchMap(t => (t ? this.service.linkOptions(t) : of([] as NewsLinkOption[])))),
    { initialValue: [] as NewsLinkOption[] },
  );
  protected readonly iaChoices = computed(() => this.iaOptions());

  protected readonly isNew = computed(() => !this.item());
  protected readonly heading = computed(() => (this.isNew() ? 'Nouvelle actualité' : 'Modifier l’actualité'));
  /** Un chercheur soumet ses actualités à validation (BUG-11) ; l’administration publie directement. */
  protected readonly needsReview = computed(() => !this.staff());
  protected readonly choice = computed<Choice>(() => {
    const s = this.draft().statut;
    return s === 'PROGRAMMEE' ? 'PROGRAMMEE' : s === 'BROUILLON' ? 'BROUILLON' : 'PUBLIEE';
  });
  protected readonly dirty = computed(() => JSON.stringify(this.draft()) !== this.initial() || !!this.imageFile());
  /** Erreurs affichées après une première tentative d'enregistrement, mises à jour pendant la saisie. */
  protected readonly shownErrors = computed(() => {
    const kind = this.submitted();
    if (!kind) return {};
    const d = this.draft();
    return newsErrors(kind === 'draft' ? { ...d, statut: 'BROUILLON' } : d, { rich: this.rich, publish: kind === 'publish' });
  });
  protected readonly errorCount = computed(() => Object.keys(this.shownErrors()).length);
  protected readonly minutes = computed(() => readingMinutes(this.draft().contenu));
  protected readonly scheduleValue = computed(() => toLocalInput(this.draft().datePublication));
  protected readonly minSchedule = toLocalInput(new Date(Date.now() + 5 * 60_000).toISOString());

  protected readonly primaryLabel = computed(() => {
    const c = this.choice();
    if (c === 'BROUILLON') return 'Enregistrer le brouillon';
    if (c === 'PROGRAMMEE') return 'Programmer';
    if (this.needsReview()) return 'Soumettre pour validation';
    return this.item()?.statut === 'PUBLIEE' ? 'Mettre à jour' : 'Publier';
  });

  protected readonly authorValue = computed(() => (this.draft().auteur ? [this.draft().auteur!] : []));

  private readonly linkOptions = toSignal(
    toObservable(this.linkType).pipe(switchMap(t => (t
      ? this.service.linkOptions(t).pipe(map(o => ({ loading: false, options: o })), startWith({ loading: true, options: [] as NewsLinkOption[] }))
      : of({ loading: false, options: [] as NewsLinkOption[] })))),
    { initialValue: { loading: false, options: [] as NewsLinkOption[] } },
  );
  protected readonly linkLoading = computed(() => this.linkOptions().loading);
  protected readonly linkChoices = computed(() => this.linkOptions().options);
  protected readonly linkValue = computed<NewsLinkOption | null>(() => {
    const l = this.draft().elementLie;
    return l ? { ref: l.ref, titre: l.titre, detail: LINK_LABEL[l.type] } : null;
  });

  /** Carte telle qu'elle sera publiée (aperçu). */
  protected readonly previewCard = computed<NewsSummary>(() => {
    const d = this.draft();
    const cat = this.categories().find(c => c.slug === d.categorie) ?? null;
    const now = new Date().toISOString();
    const authorName = this.people().find(p => p.key === d.auteur)?.name ?? this.meName();
    const [prenom, ...rest] = authorName.split(' ');
    return {
      id: d.id ?? 0, slug: d.slug || slugify(d.titre), titre: d.titre || 'Titre de l’actualité', chapeau: d.chapeau || leadFrom(d.contenu),
      categorie: cat, axe: this.axes().find(a => a.slug === d.axe) ?? null,
      image: d.image ? { ...d.image, url: this.imagePreview() ?? d.image.url } : null,
      auteur: authorName ? { slug: null, prenom: prenom ?? '', nom: rest.join(' '), grade: null, photoUrl: null } : null,
      aLaUne: d.aLaUne, statut: 'PUBLIEE', datePublication: d.datePublication ?? now, createdAt: now, updatedAt: null,
    };
  });

  private autosaveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const item = this.item();
      untracked(() => this.reset(item));
    });
    effect(() => {
      const d = this.draft();
      if (!this.isBrowser || !this.dirty()) return;
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = setTimeout(() => this.writeAutosave(d), AUTOSAVE_MS);
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.autosaveTimer);
      const url = this.imagePreview();
      if (url && this.isBrowser) URL.revokeObjectURL(url);
    });
  }

  // ── Mise à jour des champs ─────────────────────────────────────────
  protected patch(change: Partial<NewsDraft>): void {
    this.draft.update(d => ({ ...d, ...change }));
  }

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected setTitle(titre: string): void {
    this.patch(this.slugEdited() || !this.isNew() ? { titre } : { titre, slug: slugify(titre) });
  }

  protected setSlug(value: string): void {
    this.slugEdited.set(true);
    this.patch({ slug: value.toLowerCase().replace(/\s+/g, '-') });
  }

  protected setChoice(c: Choice): void {
    this.patch({ statut: c, datePublication: c === 'PROGRAMMEE' ? this.draft().datePublication : c === 'PUBLIEE' ? this.item()?.datePublication ?? null : null });
  }

  protected setSchedule(value: string): void {
    this.patch({ datePublication: value ? new Date(value).toISOString() : null });
  }

  protected setAuthor(keys: string[]): void {
    this.patch({ auteur: keys[0] ?? null });
  }

  protected setIaSource(t: string): void {
    this.iaSource.set(t as 'PUBLICATION' | 'EVENEMENT' | '');
    this.iaRef.set('');
    this.iaDraft.set(null);
    if (t && this.iaOn() === null) this.ia.check();
  }

  protected draftWithIa(): void {
    const source = this.iaSource();
    const id = idFromSlug(this.iaRef());
    if (!source || id === null || this.iaBusy()) return;
    this.iaBusy.set(true);
    this.iaDraft.set(null);
    this.ia.newsDraft(source, id).subscribe({
      next: d => { this.iaBusy.set(false); this.iaDraft.set(d); },
      error: err => { this.iaBusy.set(false); this.toast.error(httpErrorMessage(err, 'Le brouillon n’a pas pu être rédigé.')); },
    });
  }

  protected useIaDraft(): void {
    const d = this.iaDraft();
    if (!d) return;
    this.setTitle(d.titre);
    this.patch(this.rich ? { contenu: d.contenu, chapeau: d.resume } : { contenu: d.contenu });
    this.iaDraft.set(null);
    this.toast.info('Brouillon repris dans le formulaire : relisez-le avant d’enregistrer.');
  }

  protected setLinkType(t: string): void {
    this.linkType.set(t as NewsLinkType | '');
    this.patch({ elementLie: null });
  }

  protected setLink(o: NewsLinkOption | null): void {
    const type = this.linkType();
    this.patch({ elementLie: o && type ? { type, ref: o.ref, titre: o.titre } : null });
  }

  protected onImage(files: File[]): void {
    const file = files[0];
    if (!file) return;
    const old = this.imagePreview();
    if (old) URL.revokeObjectURL(old);
    this.imageFile.set(file);
    this.imagePreview.set(URL.createObjectURL(file));
    const current = this.draft().image;
    this.patch({ image: { url: current?.url ?? '', alt: current?.alt ?? '', legende: current?.legende ?? null, credit: current?.credit ?? null } });
  }

  protected removeImage(): void {
    const old = this.imagePreview();
    if (old) URL.revokeObjectURL(old);
    this.imageFile.set(null);
    this.imagePreview.set(null);
    this.patch({ image: null });
  }

  protected patchImage(change: Partial<NonNullable<NewsDraft['image']>>): void {
    const img = this.draft().image;
    if (img) this.patch({ image: { ...img, ...change } });
  }

  protected err(f: NewsField): string | undefined {
    return this.shownErrors()[f];
  }

  // ── Brouillon automatique ──────────────────────────────────────────
  private get storageKey(): string {
    return `limtic-news-draft-${this.item()?.id ?? 'new'}`;
  }

  private writeAutosave(draft: NewsDraft): void {
    try { localStorage.setItem(this.storageKey, JSON.stringify({ at: new Date().toISOString(), draft } satisfies Autosaved)); } catch { /* stockage indisponible */ }
  }

  private clearAutosave(): void {
    try { localStorage.removeItem(this.storageKey); } catch { /* stockage indisponible */ }
  }

  protected restoreAutosave(): void {
    const saved = this.restore();
    if (!saved) return;
    this.draft.set(saved.draft);
    this.linkType.set(saved.draft.elementLie?.type ?? '');
    this.slugEdited.set(true);
    this.restore.set(null);
  }

  protected dismissAutosave(): void {
    this.restore.set(null);
    this.clearAutosave();
  }

  protected autosaveDate(s: Autosaved): string {
    return dateTime(s.at);
  }

  private reset(item: NewsItem | null): void {
    const d: NewsDraft = item ? draftOf(item) : { ...blankDraft(), auteur: this.me(), statut: 'PUBLIEE' };
    this.draft.set(d);
    this.initial.set(JSON.stringify(d));
    this.slugEdited.set(!!item);
    this.linkType.set(d.elementLie?.type ?? '');
    this.submitted.set(null);
    this.preview.set(this.openPreview());
    this.imageFile.set(null);
    this.imagePreview.set(null);
    if (!this.isBrowser) return;
    try {
      const raw = localStorage.getItem(this.storageKey);
      const saved = raw ? (JSON.parse(raw) as Autosaved) : null;
      this.restore.set(saved?.draft && JSON.stringify(saved.draft) !== this.initial() ? saved : null);
    } catch {
      this.restore.set(null);
    }
  }

  // ── Enregistrement ─────────────────────────────────────────────────
  protected requestClose(): void {
    this.side().requestClose();
  }

  protected onClosed(): void {
    this.clearAutosave();
    this.closed.emit();
  }

  protected saveDraft(): void {
    this.submit('draft');
  }

  protected submit(kind: 'draft' | 'publish'): void {
    if (kind === 'publish' && this.choice() === 'BROUILLON') kind = 'draft';
    this.submitted.set(kind);
    const base = this.draft();
    const errors = newsErrors(kind === 'draft' ? { ...base, statut: 'BROUILLON' } : base, { rich: this.rich, publish: kind === 'publish' });
    if (Object.keys(errors).length) {
      this.preview.set(false);
      queueMicrotask(() => this.focusFirstError(errors));
      return;
    }
    const statut: NewsStatus = kind === 'draft' ? 'BROUILLON' : this.needsReview() && base.statut === 'PUBLIEE' ? 'EN_ATTENTE' : base.statut;
    const draft: NewsDraft = {
      ...base,
      statut,
      slug: this.rich ? base.slug || slugify(base.titre) : base.slug,
      chapeau: this.rich ? base.chapeau.trim() : leadFrom(base.contenu),
      aLaUne: this.staff() && base.aLaUne,
      datePublication: statut === 'PROGRAMMEE' ? base.datePublication : statut === 'PUBLIEE' ? this.item()?.datePublication ?? null : null,
    };
    this.busy.set(true);
    this.service.save(draft, this.imageFile()).pipe(catchError(err => {
      this.busy.set(false);
      this.toast.error(this.errorMessage(err));
      return of(null);
    })).subscribe(saved => {
      if (!saved) return;
      this.busy.set(false);
      this.clearAutosave();
      this.initial.set(JSON.stringify(this.draft()));
      this.imageFile.set(null);
      this.toast.success(successMessage(saved, !!this.item()));
      this.saved.emit(saved);
    });
  }

  private errorMessage(err: unknown): string {
    return (err as { status?: number })?.status === 403 && this.staff() && !this.rich
      ? 'Action temporairement réservée aux chercheurs : correction en cours côté serveur.'
      : httpErrorMessage(err, 'L’enregistrement de l’actualité a échoué.');
  }

  private focusFirstError(errors: Partial<Record<NewsField, string>>): void {
    const first = FIELD_ORDER.find(f => errors[f]);
    if (!first) return;
    const el = this.host.nativeElement.querySelector<HTMLElement>(`#${this.id}-${first}`);
    el?.focus();
    el?.scrollIntoView({ block: 'center' });
  }
}

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function successMessage(n: NewsItem, edited: boolean): string {
  switch (n.statut) {
    case 'PUBLIEE': return edited ? `« ${n.titre} » est mise à jour sur le site.` : `« ${n.titre} » est publiée.`;
    case 'PROGRAMMEE': return `« ${n.titre} » sera publiée le ${dateTime(n.datePublication)}.`;
    case 'EN_ATTENTE': return `« ${n.titre} » est transmise pour validation.`;
    default: return `Brouillon « ${n.titre} » enregistré.`;
  }
}
