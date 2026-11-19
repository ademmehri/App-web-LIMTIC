import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, computed, effect, inject, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { Icon } from '../../shared/icon/icon';
import { CareerEntry, LabDirector, LabDirectorUpdate } from '../../models/director.model';
import { DirectorService } from '../../services/director.service';
import { ResearcherService } from '../../services/researcher.service';
import { AuthService } from '../../services/auth-service';
import { sanitizeRichText } from '../rich-text';
import { ADMIN_SHELL } from '../../admin/core/admin-shell';

type CareerDraft = Omit<CareerEntry, 'id'> & { key: number; current: boolean };
type Command = 'bold' | 'italic' | 'insertUnorderedList' | 'insertOrderedList' | 'createLink' | 'removeFormat';

const CITATION_MAX = 300;
const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Administration « Direction du laboratoire » (/admin/parametres/direction),
 * réservée au super-administrateur et au directeur (contrôle final côté back).
 */
@Component({
  selector: 'app-director-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, Icon],
  templateUrl: './director-admin.html',
  styleUrls: ['./director-admin.css', './director-admin-career.css'],
})
export class DirectorAdmin {
  protected readonly inShell = inject(ADMIN_SHELL, { optional: true }) ?? false;
  private readonly service = inject(DirectorService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly editor = viewChild<ElementRef<HTMLDivElement>>('editor');
  protected readonly isAdmin = inject(AuthService).isAdmin;

  protected readonly citationMax = CITATION_MAX;
  protected readonly toolbar: { cmd: Command; label: string; text: string }[] = [
    { cmd: 'bold', label: 'Gras', text: 'G' },
    { cmd: 'italic', label: 'Italique', text: 'I' },
    { cmd: 'insertUnorderedList', label: 'Liste à puces', text: '•' },
    { cmd: 'insertOrderedList', label: 'Liste numérotée', text: '1.' },
    { cmd: 'createLink', label: 'Insérer un lien', text: 'Lien' },
    { cmd: 'removeFormat', label: 'Effacer la mise en forme', text: 'Effacer' },
  ];

  protected readonly researchers = toSignal(inject(ResearcherService).list().pipe(catchError(() => of([]))), { initialValue: [] });
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);
  protected readonly message = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // ── Formulaire ─────────────────────────────────────────────────────
  protected readonly slug = signal('');
  protected readonly fonction = signal('Directeur du laboratoire');
  protected readonly titreMot = signal('');
  protected readonly motHtml = signal('');
  protected readonly titreCitation = signal('Notre vision');
  protected readonly citation = signal('');
  protected readonly telephone = signal('');
  protected readonly career = signal<CareerDraft[]>([]);

  protected readonly signatureFile = signal<File | null>(null);
  protected readonly portraitFile = signal<File | null>(null);
  protected readonly signatureUrl = signal<string | null>(null);
  protected readonly portraitUrl = signal<string | null>(null);
  private removeSignature = false;
  private removePortrait = false;
  private nextKey = 1;
  private initialHtml = '';

  protected readonly citationLeft = computed(() => CITATION_MAX - this.citation().length);
  protected readonly errors = computed(() => {
    const list: string[] = [];
    if (!this.slug()) list.push('Choisissez le directeur parmi les chercheurs.');
    if (this.citation().length > CITATION_MAX) list.push(`La citation dépasse ${CITATION_MAX} caractères.`);
    this.career().forEach((c, i) => {
      if (!c.intitule.trim() || !c.etablissement.trim() || !c.dateDebut) {
        list.push(`Parcours, entrée ${i + 1} : intitulé, établissement et date de début sont obligatoires.`);
      } else if (!c.current && c.dateFin && c.dateFin < c.dateDebut) {
        list.push(`Parcours, entrée ${i + 1} : la date de fin précède la date de début.`);
      }
    });
    return list;
  });

  constructor() {
    inject(Title).setTitle('Direction du laboratoire — Administration LIMTIC');
    this.service.get().subscribe({
      next: d => { this.fill(d); this.loading.set(false); },
      error: () => { this.loading.set(false); this.loadError.set(true); },
    });

    // L'éditeur reçoit le contenu initial une seule fois (sinon le curseur saute)
    effect(() => {
      const el = this.editor()?.nativeElement;
      if (el && this.isBrowser && !el.dataset['ready']) {
        el.innerHTML = this.initialHtml;
        el.dataset['ready'] = '1';
      }
    });

    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      for (const url of [this.signatureUrl(), this.portraitUrl()]) if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    });
  }

  // ── Éditeur de texte riche ─────────────────────────────────────────
  protected exec(cmd: Command): void {
    if (!this.isBrowser) return;
    this.editor()?.nativeElement.focus();
    if (cmd === 'createLink') {
      const url = prompt('Adresse du lien (https://…)');
      if (!url || !/^(https?:\/\/|mailto:)/i.test(url.trim())) return;
      document.execCommand('createLink', false, url.trim());
    } else {
      document.execCommand(cmd);
    }
    this.syncEditor();
  }

  protected syncEditor(): void {
    const el = this.editor()?.nativeElement;
    if (el) this.motHtml.set(sanitizeRichText(el.innerHTML));
  }

  /** Collage : texte brut uniquement, pour ne pas importer de styles externes. */
  protected onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') ?? '';
    document.execCommand('insertText', false, text);
  }

  // ── Images ────────────────────────────────────────────────────────
  protected pick(kind: 'signature' | 'portrait', input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    const allowed = kind === 'signature' ? ['image/png', 'image/svg+xml'] : ['image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      this.message.set({ kind: 'error', text: kind === 'signature'
        ? 'La signature doit être un fichier PNG ou SVG à fond transparent.'
        : 'Le portrait détouré doit être un fichier PNG ou WebP à fond transparent.' });
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      this.message.set({ kind: 'error', text: 'Le fichier dépasse 2 Mo.' });
      return;
    }
    const url = URL.createObjectURL(file);
    if (kind === 'signature') { this.signatureFile.set(file); this.signatureUrl.set(url); this.removeSignature = false; }
    else { this.portraitFile.set(file); this.portraitUrl.set(url); this.removePortrait = false; }
  }

  protected clearImage(kind: 'signature' | 'portrait'): void {
    if (kind === 'signature') { this.signatureFile.set(null); this.signatureUrl.set(null); this.removeSignature = true; }
    else { this.portraitFile.set(null); this.portraitUrl.set(null); this.removePortrait = true; }
  }

  // ── Parcours ──────────────────────────────────────────────────────
  protected addEntry(): void {
    this.career.update(list => [...list, {
      key: this.nextKey++, intitule: '', etablissement: '', dateDebut: '', dateFin: null, current: false,
      description: null, chiffres: [],
    }]);
  }

  protected updateEntry(index: number, change: Partial<CareerDraft>): void {
    this.career.update(list => list.map((c, i) => (i === index ? { ...c, ...change } : c)));
  }

  protected move(index: number, step: -1 | 1): void {
    this.career.update(list => {
      const next = [...list];
      const target = index + step;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  protected removeEntry(index: number): void {
    this.career.update(list => list.filter((_, i) => i !== index));
  }

  // ── Enregistrement ────────────────────────────────────────────────
  protected save(): void {
    this.syncEditor();
    if (this.errors().length) {
      this.message.set({ kind: 'error', text: 'Le formulaire contient des erreurs : voir la liste ci-dessus.' });
      return;
    }
    const update: LabDirectorUpdate = {
      chercheurSlug: this.slug(),
      fonction: this.fonction(),
      titreMot: this.titreMot().trim() || null,
      motHtml: this.motHtml() || null,
      titreCitation: this.titreCitation().trim() || null,
      citation: this.citation().trim() || null,
      telephone: this.telephone().trim() || null,
      supprimerSignature: this.removeSignature,
      supprimerPortrait: this.removePortrait,
      parcours: this.career().map(({ key: _key, current, ...c }) => ({
        ...c,
        intitule: c.intitule.trim(),
        etablissement: c.etablissement.trim(),
        description: c.description?.trim() || null,
        dateFin: current ? null : c.dateFin || null,
      })),
    };
    this.saving.set(true);
    this.message.set(null);
    this.service.save(update, this.signatureFile(), this.portraitFile()).subscribe({
      next: d => {
        this.saving.set(false);
        this.fill(d, false);
        this.message.set({ kind: 'ok', text: 'Modifications enregistrées.' });
      },
      error: () => {
        this.saving.set(false);
        this.message.set({ kind: 'error', text: 'L’enregistrement a échoué. Réessayez ou contactez l’équipe technique.' });
      },
    });
  }

  private fill(d: LabDirector, withEditor = true): void {
    this.slug.set(d.chercheur.slug);
    this.fonction.set(d.fonction);
    this.titreMot.set(d.titreMot ?? '');
    this.motHtml.set(sanitizeRichText(d.motHtml));
    if (withEditor) this.initialHtml = this.motHtml();
    this.titreCitation.set(d.titreCitation ?? '');
    this.citation.set(d.citation ?? '');
    this.telephone.set(d.telephone ?? '');
    this.signatureUrl.set(d.signatureUrl);
    this.portraitUrl.set(d.portraitUrl);
    this.signatureFile.set(null);
    this.portraitFile.set(null);
    this.removeSignature = false;
    this.removePortrait = false;
    this.career.set(d.parcours.map(({ id: _id, ...c }) => ({ ...c, key: this.nextKey++, current: !c.dateFin })));
  }
}
