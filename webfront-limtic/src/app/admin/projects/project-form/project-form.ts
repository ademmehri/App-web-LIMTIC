import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';

import { ProjectMember, ProjectType, ResearchProject } from '../../../models/project.model';
import { ResearchAxis } from '../../../models/researcher.model';
import { PROJECT_TYPES, TYPE_LABEL } from '../../../projects/project-utils';
import { Icon } from '../../../shared/icon/icon';
import { previewUrl } from '../../../shared/pending-uploads';
import { RichTextEditor } from '../../../shared/rich-text-editor/rich-text-editor';
import { AdminAccess } from '../../core/admin-access.service';
import { FileDropzone } from '../../ui/file-dropzone/file-dropzone';
import { PersonPicker, PickOption } from '../../ui/person-picker/person-picker';
import { ProjectField, projectErrors, suggestedSlug } from '../project-validation';
import { ProjectTeamEditor } from '../project-team-editor/project-team-editor';
import { WorkPackagesEditor } from '../work-packages-editor/work-packages-editor';

export interface PublicationOption {
  id: number;
  titre: string;
  detail: string;
}

const MAX_KEYWORDS = 12;

/**
 * Formulaire d'un projet : version courte (panneau « Créer un projet ») ou complète (`full`,
 * sections Identité, Période, Équipe, Partenaires, Contenu, Lots de travail, Publication).
 * Le parent garde le projet et reçoit chaque modification par `changed`.
 */
@Component({
  selector: 'app-project-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RichTextEditor, FileDropzone, PersonPicker, ProjectTeamEditor, WorkPackagesEditor],
  templateUrl: './project-form.html',
  styleUrls: ['./project-form.css', './project-form-content.css'],
})
export class ProjectForm {
  /** La mise en avant sur l'accueil est réservée à l'administration ; un chercheur voit l'étape de validation. */
  protected readonly staff = inject(AdminAccess).isStaff();
  readonly formId = input.required<string>();
  readonly project = input.required<ResearchProject>();
  readonly full = input(false);
  readonly people = input<PickOption[]>([]);
  readonly axes = input<ResearchAxis[]>([]);
  readonly publications = input<PublicationOption[]>([]);
  readonly submitted = input(false);
  /** Le serveur enregistre-t-il les champs enrichis ? Sinon, ils sont signalés comme non enregistrés. */
  readonly rich = input(true);

  readonly changed = output<ResearchProject>();
  readonly submitForm = output<void>();

  protected readonly types = PROJECT_TYPES;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly slugTouched = signal(false);
  protected readonly keyword = signal('');
  protected readonly pubQuery = signal('');

  protected readonly errors = computed(() => projectErrors(this.project(), this.rich()));
  protected readonly coordKeys = computed(() => {
    const c = this.project().coordinateur;
    return c?.slug ? [c.slug] : [];
  });
  protected readonly programmes = computed(() => ['PRIMA', 'Horizon Europe', 'Erasmus+', 'Coopération bilatérale', 'PRF (MESRS)', 'Projet interne']);
  protected readonly pubMatches = computed(() => {
    const q = this.pubQuery().trim().toLowerCase();
    const chosen = new Set(this.project().publicationIds);
    if (q.length < 2) return [];
    return this.publications().filter(p => !chosen.has(p.id) && p.titre.toLowerCase().includes(q)).slice(0, 6);
  });
  protected readonly chosenPubs = computed(() => {
    const byId = new Map(this.publications().map(p => [p.id, p]));
    return this.project().publicationIds.map(id => byId.get(id) ?? { id, titre: `Publication n° ${id}`, detail: '' });
  });

  protected err(field: ProjectField): string | null {
    return this.submitted() ? this.errors()[field] ?? null : null;
  }

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected checked(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected patch(change: Partial<ResearchProject>): void {
    const next = { ...this.project(), ...change };
    if (!this.slugTouched() && ('titre' in change || 'acronyme' in change)) next.slug = suggestedSlug(next);
    this.changed.emit(next);
  }

  protected setSlug(value: string): void {
    this.slugTouched.set(true);
    this.patch({ slug: value.toLowerCase().replace(/[^a-z0-9-]/g, '-') });
  }

  protected setType(value: string): void {
    this.patch({ type: (value || null) as ProjectType | null });
  }

  protected setCoordinator(keys: string[]): void {
    const key = keys[keys.length - 1];
    this.patch({ coordinateur: key ? this.toMember(key, 'Coordination') : null });
  }

  protected setBudget(value: string): void {
    const n = value.trim() === '' ? null : Number(value);
    this.patch({ budget: n });
  }

  /** Même axe : même slug, ou même nom (le back enregistre les noms des axes). */
  private static sameAxis(a: ResearchAxis, b: ResearchAxis): boolean {
    return a.slug === b.slug || a.nom.trim().toLowerCase() === b.nom.trim().toLowerCase();
  }

  protected toggleAxis(axis: ResearchAxis, on: boolean): void {
    const axes = this.project().axes.filter(a => !ProjectForm.sameAxis(a, axis));
    this.patch({ axes: on ? [...axes, axis] : axes });
  }

  protected hasAxis(axis: ResearchAxis): boolean {
    return this.project().axes.some(a => ProjectForm.sameAxis(a, axis));
  }

  // ── Mots-clés ──────────────────────────────────────────────────────
  protected addKeyword(event?: Event): void {
    event?.preventDefault();
    const words = this.keyword().split(/[,;]+/).map(w => w.trim()).filter(Boolean);
    const current = this.project().motsCles;
    const next = [...current, ...words.filter(w => !current.some(c => c.toLowerCase() === w.toLowerCase()))].slice(0, MAX_KEYWORDS);
    this.keyword.set('');
    if (next.length !== current.length) this.patch({ motsCles: next });
  }

  protected removeKeyword(k: string): void {
    this.patch({ motsCles: this.project().motsCles.filter(x => x !== k) });
  }

  protected onKeywordKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') this.addKeyword(event);
    else if (event.key === 'Backspace' && !this.keyword() && this.project().motsCles.length) {
      this.removeKeyword(this.project().motsCles[this.project().motsCles.length - 1]);
    }
  }

  // ── Objectifs ──────────────────────────────────────────────────────
  protected setGoal(i: number, value: string): void {
    this.patch({ objectifs: this.project().objectifs.map((g, j) => (j === i ? value : g)) });
  }

  protected addGoal(): void {
    this.patch({ objectifs: [...this.project().objectifs, ''] });
  }

  protected removeGoal(i: number): void {
    this.patch({ objectifs: this.project().objectifs.filter((_, j) => j !== i) });
  }

  protected moveGoal(i: number, delta: -1 | 1): void {
    const list = [...this.project().objectifs];
    const j = i + delta;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.patch({ objectifs: list });
  }

  // ── Image et publications ──────────────────────────────────────────
  protected pickImage(files: File[]): void {
    const f = files[0];
    if (!f) return;
    this.patch({ imageUrl: previewUrl(f) });
  }

  protected clearImage(): void {
    this.patch({ imageUrl: null });
  }

  protected addPublication(id: number): void {
    this.pubQuery.set('');
    this.patch({ publicationIds: [...this.project().publicationIds, id] });
  }

  protected removePublication(id: number): void {
    this.patch({ publicationIds: this.project().publicationIds.filter(x => x !== id) });
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.submitForm.emit();
  }

  private toMember(key: string, role: string): ProjectMember {
    const o = this.people().find(p => p.key === key);
    const [prenom, ...rest] = (o?.name ?? key).split(' ');
    return { slug: key, prenom, nom: rest.join(' '), photoUrl: o?.photo ?? null, role, type: 'CHERCHEUR' };
  }
}
