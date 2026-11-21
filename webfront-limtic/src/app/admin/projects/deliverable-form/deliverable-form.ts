import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Deliverable, ProjectMember, WorkPackage } from '../../../models/project.model';
import { DELIVERABLE_LABEL, DELIVERABLE_STATUSES, fullName } from '../../../projects/project-utils';

export interface DeliverableDraft {
  lotId: number | null;
  item: Deliverable;
}

export function deliverableErrors(d: DeliverableDraft): Partial<Record<'titre' | 'lot' | 'avancement', string>> {
  const e: Partial<Record<'titre' | 'lot' | 'avancement', string>> = {};
  if (!d.item.titre.trim()) e.titre = 'Indiquez le titre du livrable.';
  if (d.lotId === null) e.lot = 'Choisissez le lot de travail.';
  const a = d.item.avancement;
  if (a !== null && (a < 0 || a > 100)) e.avancement = 'Entre 0 et 100.';
  return e;
}

/** Livrable ou tâche : titre, lot, échéance, statut, avancement, responsable, visibilité. */
@Component({
  selector: 'app-deliverable-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let d = draft().item;
    @let id = formId();
    <form class="form" [id]="id" novalidate (submit)="$event.preventDefault(); submitForm.emit()">
      <div class="bo-field" [class.is-invalid]="err('titre')">
        <label [for]="id + '-titre'">Titre<span class="bo-req">*</span></label>
        <input [id]="id + '-titre'" [value]="d.titre" maxlength="160" (input)="set({ titre: text($event) })" [attr.aria-invalid]="!!err('titre')" />
        @if (err('titre')) { <p class="bo-field__error">{{ err('titre') }}</p> }
      </div>
      <div class="bo-field" [class.is-invalid]="err('lot')">
        <label [for]="id + '-lot'">Lot de travail<span class="bo-req">*</span></label>
        <select [id]="id + '-lot'" (change)="setLot(text($event))" [attr.aria-invalid]="!!err('lot')">
          <option value="" [selected]="draft().lotId === null">Choisir…</option>
          @for (l of lots(); track l.id) { <option [value]="l.id" [selected]="draft().lotId === l.id">{{ l.code ? l.code + ' · ' : '' }}{{ l.titre }}</option> }
        </select>
        @if (err('lot')) { <p class="bo-field__error">{{ err('lot') }}</p> }
        @if (!lots().length) { <p class="bo-field__hint">Ajoutez d’abord un lot de travail dans la fiche du projet.</p> }
      </div>
      <div class="row">
        <div class="bo-field">
          <label [for]="id + '-due'">Échéance</label>
          <input [id]="id + '-due'" type="date" [value]="d.echeance ?? ''" (input)="set({ echeance: text($event) || null })" />
        </div>
        <div class="bo-field">
          <label [for]="id + '-statut'">Statut</label>
          <select [id]="id + '-statut'" (change)="set({ statut: $any(text($event)) })">
            @for (s of statuses; track s) { <option [value]="s" [selected]="d.statut === s">{{ label[s] }}</option> }
          </select>
        </div>
      </div>
      <div class="row">
        <div class="bo-field" [class.is-invalid]="err('avancement')">
          <label [for]="id + '-pct'">Avancement (%)</label>
          <input [id]="id + '-pct'" type="number" min="0" max="100" step="5" [value]="d.avancement ?? ''" placeholder="Non renseigné" (input)="setProgress(text($event))" />
          @if (err('avancement')) { <p class="bo-field__error">{{ err('avancement') }}</p> }
        </div>
        <div class="bo-field">
          <label [for]="id + '-resp'">Responsable</label>
          <select [id]="id + '-resp'" (change)="setOwner(text($event))">
            <option value="" [selected]="!d.responsable">Non attribué</option>
            @for (p of names(); track p) { <option [value]="p" [selected]="owner() === p">{{ p }}</option> }
          </select>
        </div>
      </div>
      <label class="bo-switch"><input type="checkbox" [checked]="d.public" (change)="set({ public: checked($event) })" /> Afficher dans le calendrier de la page publique</label>
    </form>
  `,
  styles: `
    .form { display: grid; gap: 16px; }
    .row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    @media (max-width: 479px) { .row { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class DeliverableForm {
  readonly formId = input.required<string>();
  readonly draft = input.required<DeliverableDraft>();
  readonly lots = input.required<WorkPackage[]>();
  readonly people = input<ProjectMember[]>([]);
  readonly submitted = input(false);
  readonly changed = output<DeliverableDraft>();
  readonly submitForm = output<void>();

  protected readonly statuses = DELIVERABLE_STATUSES;
  protected readonly label = DELIVERABLE_LABEL;
  protected readonly names = computed(() => this.people().map(fullName));
  protected readonly owner = computed(() => (this.draft().item.responsable ? fullName(this.draft().item.responsable!) : ''));
  private readonly errors = computed(() => deliverableErrors(this.draft()));

  protected err(k: 'titre' | 'lot' | 'avancement'): string | null {
    return this.submitted() ? this.errors()[k] ?? null : null;
  }

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected checked(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected set(change: Partial<Deliverable>): void {
    this.changed.emit({ ...this.draft(), item: { ...this.draft().item, ...change } });
  }

  protected setLot(v: string): void {
    this.changed.emit({ ...this.draft(), lotId: v ? Number(v) : null });
  }

  protected setProgress(v: string): void {
    const n = v === '' ? null : Math.round(Number(v));
    this.set({ avancement: n === null || Number.isNaN(n) ? null : n });
  }

  protected setOwner(name: string): void {
    const m = this.people().find(p => fullName(p) === name);
    this.set({ responsable: m ? { prenom: m.prenom, nom: m.nom, photoUrl: m.photoUrl } : null });
  }
}
