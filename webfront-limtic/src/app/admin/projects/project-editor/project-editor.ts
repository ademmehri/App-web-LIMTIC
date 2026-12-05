import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { ResearchProject } from '../../../models/project.model';
import { ProjectService } from '../../../services/project.service';
import { PublicationService } from '../../../services/publication-service';
import { AuthService } from '../../../services/auth-service';
import { normalize } from '../../../researchers/researcher-labels';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminAccess } from '../../core/admin-access.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { LeaveGuarded } from '../../settings/settings-guard';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { ProjectForm, PublicationOption } from '../project-form/project-form';
import { SECTIONS, blankProject, projectErrors } from '../project-validation';
import { isMine } from '../project-admin-labels';

/** Modification complète d'un projet (/admin/projets/:id/modifier, /admin/projets/nouveau). */
@Component({
  selector: 'app-project-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ConfirmDialog, ProjectForm],
  templateUrl: './project-editor.html',
  styleUrl: './project-editor.css',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class ProjectEditor implements LeaveGuarded {
  private readonly service = inject(ProjectService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  private readonly auth = inject(AuthService);
  private readonly staff = inject(AdminAccess).isStaff();
  private readonly idParam = inject(ActivatedRoute).snapshot.paramMap.get('id');

  protected readonly rich = this.service.richFields;
  protected readonly sections = SECTIONS;
  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });
  protected readonly publications = toSignal(
    inject(PublicationService).listerPubliees().pipe(
      map(list => list.map(p => ({ id: p.id, titre: p.titre, detail: `${p.anneePublication} · ${p.auteurNomComplet}` }) as PublicationOption)),
      catchError(() => of([] as PublicationOption[])),
    ),
    { initialValue: [] as PublicationOption[] },
  );

  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly forbidden = signal(false);
  protected readonly project = signal<ResearchProject | null>(null);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly confirming = signal(false);
  private snapshot = '';
  private resolveLeave: ((ok: boolean) => void) | null = null;

  protected readonly isNew = this.idParam === 'nouveau';
  protected readonly dirty = computed(() => !!this.project() && JSON.stringify(this.project()) !== this.snapshot);
  protected readonly errors = computed(() => (this.project() ? projectErrors(this.project()!, this.rich) : {}));
  protected readonly sectionErrors = computed(() => {
    const e = this.errors();
    return Object.fromEntries(SECTIONS.map(s => [s.key, this.submitted() ? s.fields.filter(f => e[f]).length : 0])) as Record<string, number>;
  });

  constructor() {
    if (this.isNew) {
      this.ready(blankProject());
      return;
    }
    this.service.adminGet(Number(this.idParam)).subscribe({
      next: p => {
        const u = this.auth.user();
        if (!this.staff && !isMine(p, u ? normalize(`${u.prenom} ${u.nom}`) : '')) { this.forbidden.set(true); this.loading.set(false); return; }
        this.ready(p);
      },
      error: () => { this.notFound.set(true); this.loading.set(false); },
    });
  }

  private ready(p: ResearchProject): void {
    this.project.set(p);
    this.snapshot = JSON.stringify(p);
    this.loading.set(false);
  }

  protected goTo(key: string): void {
    this.doc.getElementById(`sec-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected save(): void {
    const p = this.project();
    this.submitted.set(true);
    if (!p) return;
    const errors = Object.keys(projectErrors(p, this.rich));
    if (errors.length) {
      const first = SECTIONS.find(s => s.fields.some(f => errors.includes(f)));
      if (first) this.goTo(first.key);
      this.toast.error(`${errors.length} champ${errors.length > 1 ? 's' : ''} à corriger avant d’enregistrer.`);
      return;
    }
    this.saving.set(true);
    this.service.save(p).subscribe({
      next: saved => {
        this.saving.set(false);
        this.ready(saved);
        this.toast.success(this.staff
          ? `Projet « ${saved.acronyme ?? saved.titre} » enregistré.`
          : `Projet « ${saved.acronyme ?? saved.titre} » enregistré et soumis à la validation de l’administration.`);
        this.router.navigate(['/admin/projets', saved.id]);
      },
      error: err => { this.saving.set(false); this.toast.error(httpErrorMessage(err, 'L’enregistrement a échoué.')); },
    });
  }

  protected cancel(): void {
    this.router.navigate(this.isNew ? ['/admin/projets'] : ['/admin/projets', this.idParam]);
  }

  canLeave(): boolean | Promise<boolean> {
    if (!this.dirty() || this.saving()) return true;
    this.confirming.set(true);
    return new Promise(resolve => (this.resolveLeave = resolve));
  }

  protected leave(ok: boolean): void {
    this.confirming.set(false);
    if (ok) this.snapshot = JSON.stringify(this.project());
    this.resolveLeave?.(ok);
    this.resolveLeave = null;
  }

  protected onBeforeUnload(e: BeforeUnloadEvent): void {
    if (this.dirty()) e.preventDefault();
  }
}
