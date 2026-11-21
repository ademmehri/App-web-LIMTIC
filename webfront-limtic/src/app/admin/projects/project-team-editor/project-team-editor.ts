import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { ExternalParticipant, ProjectMember, ProjectPartner, ResearchProject } from '../../../models/project.model';
import { Icon } from '../../../shared/icon/icon';
import { previewUrl } from '../../../shared/pending-uploads';
import { FileDropzone } from '../../ui/file-dropzone/file-dropzone';
import { PersonPicker, PickOption } from '../../ui/person-picker/person-picker';

/** Sections « Équipe » et « Partenaires » du formulaire complet d'un projet. */
@Component({
  selector: 'app-project-team-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FileDropzone, PersonPicker],
  templateUrl: './project-team-editor.html',
  styleUrl: './project-team-editor.css',
})
export class ProjectTeamEditor {
  readonly project = input.required<ResearchProject>();
  readonly people = input<PickOption[]>([]);
  readonly coordError = input<string | null>(null);
  readonly changed = output<ResearchProject>();

  protected readonly coordKeys = computed(() => {
    const c = this.project().coordinateur;
    return c?.slug ? [c.slug] : [];
  });
  protected readonly memberKeys = computed(() => this.project().membres.map(m => m.slug).filter((s): s is string => !!s));
  /** Membres sans fiche dans la liste (doctorants, anciens chercheurs) : conservés tels quels. */
  private readonly unlisted = computed(() => this.project().membres.filter(m => !m.slug || !this.people().some(p => p.key === m.slug)));

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  private patch(change: Partial<ResearchProject>): void {
    this.changed.emit({ ...this.project(), ...change });
  }

  protected setCoordinator(keys: string[]): void {
    const key = keys[keys.length - 1];
    this.patch({ coordinateur: key ? this.member(key, this.project().coordinateur?.role ?? 'Coordination') : null });
  }

  protected setMembers(keys: string[]): void {
    const current = new Map(this.project().membres.map(m => [m.slug, m]));
    const listed = keys.map(k => current.get(k) ?? this.member(k, null));
    this.patch({ membres: [...this.unlisted().filter(m => !m.slug || !keys.includes(m.slug)), ...listed] });
  }

  protected setRole(i: number, role: string): void {
    this.patch({ membres: this.project().membres.map((m, j) => (j === i ? { ...m, role: role.trim() || null } : m)) });
  }

  // ── Participants externes ──────────────────────────────────────────
  protected setExternal(i: number, change: Partial<ExternalParticipant>): void {
    this.patch({ participantsExternes: this.project().participantsExternes.map((x, j) => (j === i ? { ...x, ...change } : x)) });
  }

  protected addExternal(): void {
    this.patch({ participantsExternes: [...this.project().participantsExternes, { nom: '', etablissement: null, role: null }] });
  }

  protected removeExternal(i: number): void {
    this.patch({ participantsExternes: this.project().participantsExternes.filter((_, j) => j !== i) });
  }

  // ── Partenaires ────────────────────────────────────────────────────
  protected setPartner(i: number, change: Partial<ProjectPartner>): void {
    this.patch({ partenaires: this.project().partenaires.map((x, j) => (j === i ? { ...x, ...change } : x)) });
  }

  protected addPartner(): void {
    this.patch({ partenaires: [...this.project().partenaires, { etablissement: '', pays: '', codePays: null, logoUrl: null, role: 'PARTENAIRE' }] });
  }

  protected removePartner(i: number): void {
    this.patch({ partenaires: this.project().partenaires.filter((_, j) => j !== i) });
  }

  /** Aperçu local ; le fichier est envoyé avec le projet (`logos[]`). */
  protected pickLogo(i: number, files: File[]): void {
    if (files[0]) this.setPartner(i, { logoUrl: previewUrl(files[0]) });
  }

  private member(key: string, role: string | null): ProjectMember {
    const o = this.people().find(p => p.key === key);
    const [prenom, ...rest] = (o?.name ?? key).split(' ');
    return { slug: key, prenom, nom: rest.join(' '), photoUrl: o?.photo ?? null, role, type: 'CHERCHEUR' };
  }
}
