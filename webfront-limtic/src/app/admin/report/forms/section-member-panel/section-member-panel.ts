import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, switchMap } from 'rxjs';

import { Cadre } from '../../../../models/cadre.model';
import { Chercheur } from '../../../../models/moderator.model';
import { AdminStudent } from '../../../../models/student.model';
import { AdminService } from '../../../../services/admin-service';
import { CadreService } from '../../../../services/cadre.service';
import { StudentService } from '../../../../services/student.service';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { MemberOptions, MemberOptionsService } from '../../../core/member-options.service';
import { MemberForm, MemberKind, MemberSave } from '../../../members/member-form/member-form';
import { SidePanel } from '../../../ui/side-panel/side-panel';

const TITLE: Record<MemberKind, [string, string]> = {
  chercheurs: ['Ajouter un chercheur', 'Modifier la fiche du chercheur'],
  doctorants: ['Ajouter un doctorant', 'Compléter la fiche du doctorant'],
  masteriens: ['Ajouter un mastérien', 'Compléter la fiche du mastérien'],
  cadres: ['Ajouter un cadre', 'Compléter la fiche du cadre'],
};

/**
 * Fiche d'un membre ouverte depuis une rubrique liée (F3 à F6) : le formulaire existant des membres, dans le
 * panneau latéral, enregistré par les mêmes services que les écrans Chercheurs, Doctorants, Mastériens et
 * Cadres. Une donnée n'est saisie qu'une fois : la ligne apparaît ensuite dans la rubrique.
 */
@Component({
  selector: 'app-section-member-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SidePanel, MemberForm],
  template: `
    @let t = titles();
    <app-side-panel #side [heading]="id() === null ? t[0] : t[1]" [subtitle]="subtitle()" [dirty]="dirty()" [busy]="busy()" (closed)="closed.emit()">
      @if (loading()) {
        <span class="bo-skeleton sk" aria-hidden="true"></span><p class="visually-hidden" role="status">Chargement de la fiche</p>
      } @else {
        <app-member-form formId="report-member-form" [kind]="kind()" [student]="student()" [cadre]="cadre()" [chercheur]="chercheur()"
                         [people]="options().people" [axes]="options().axes" [domaines]="options().domaines" [showCin]="showCin()"
                         (dirtyChange)="dirty.set($event)" (save)="onSave($event)" />
      }
      <div panel-footer class="foot">
        <button type="button" class="bo-btn" [disabled]="busy()" (click)="side.requestClose()">Annuler</button>
        <button type="submit" form="report-member-form" class="bo-btn bo-btn--primary" [disabled]="busy() || loading()">
          @if (busy()) { <span class="bo-spinner" aria-hidden="true"></span> } Enregistrer
        </button>
      </div>
    </app-side-panel>
  `,
  styles: `
    :host { display: contents; }
    .sk { height: 320px; border-radius: 12px; }
    .foot { display: flex; justify-content: flex-end; gap: 8px; }
  `,
})
export class SectionMemberPanel implements OnInit {
  private readonly students = inject(StudentService);
  private readonly cadres = inject(CadreService);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly form = viewChild(MemberForm);

  readonly kind = input.required<MemberKind>();
  /** Fiche à compléter ; `null` : nouvelle fiche. */
  readonly id = input<number | null>(null);
  readonly subtitle = input('');
  readonly showCin = input(false);

  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });
  protected readonly student = signal<AdminStudent | null>(null);
  protected readonly cadre = signal<Cadre | null>(null);
  protected readonly chercheur = signal<Chercheur | null>(null);
  protected readonly loading = signal(false);
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);
  protected readonly titles = () => TITLE[this.kind()];

  ngOnInit(): void {
    const id = this.id();
    if (id === null) return;
    this.loading.set(true);
    const k = this.kind();
    const done = () => this.loading.set(false);
    const fail = () => { done(); this.toast.error('La fiche n’a pas pu être chargée.'); this.closed.emit(); };
    if (k === 'doctorants' || k === 'masteriens') this.students.adminList(k).subscribe({ next: l => { this.student.set(l.find(s => s.id === id) ?? null); done(); }, error: fail });
    else if (k === 'cadres') this.cadres.list().subscribe({ next: l => { this.cadre.set(l.find(c => c.id === id) ?? null); done(); }, error: fail });
    else this.admin.getChercheur(id).subscribe({ next: c => { this.chercheur.set(c); done(); }, error: fail });
  }

  protected onSave(s: MemberSave): void {
    const id = this.id();
    this.busy.set(true);
    let req: Observable<unknown>;
    if (s.kind === 'chercheurs') {
      req = id !== null ? this.admin.updateChercheur(id, s.update) : this.admin.createChercheur(s.creation!);
    } else if (s.kind === 'cadres') {
      req = (id !== null ? this.cadres.update(id, s.input) : this.cadres.create(s.input)).pipe(
        switchMap(saved => (s.photo ? this.cadres.uploadPhoto(saved.id, s.photo).pipe(catchError(() => of(null)), map(() => saved)) : of(saved))));
    } else {
      const kind = s.kind;
      const photo = s.photo;
      req = (id !== null ? this.students.update(kind, id, s.input) : this.students.create(kind, s.input)).pipe(
        switchMap(saved => (photo ? this.students.uploadPhoto(kind, saved.id, photo).pipe(catchError(() => of(null)), map(() => saved)) : of(saved))));
    }
    req.subscribe({
      next: () => {
        this.busy.set(false);
        this.form()?.markSaved();
        this.toast.success(id !== null ? 'Fiche enregistrée : la rubrique est mise à jour.' : 'Fiche ajoutée : elle apparaît dans la rubrique si elle concerne l’année.');
        this.saved.emit();
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’enregistrement a échoué.')); },
    });
  }
}
