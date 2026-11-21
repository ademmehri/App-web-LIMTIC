import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Deliverable, ResearchProject, WorkPackage } from '../../../models/project.model';
import { fullName, team } from '../../../projects/project-utils';
import { Icon } from '../../../shared/icon/icon';

let tempId = 0;
/** Identifiants négatifs : lots et livrables pas encore enregistrés. */
export const newId = () => --tempId;

/** Section « Lots de travail » : intitulé, dates, avancement saisi et livrables (public ou interne). */
@Component({
  selector: 'app-work-packages-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './work-packages-editor.html',
  styleUrl: './work-packages-editor.css',
})
export class WorkPackagesEditor {
  readonly project = input.required<ResearchProject>();
  readonly error = input<string | null>(null);
  readonly changed = output<ResearchProject>();

  protected readonly people = computed(() => team(this.project()).map(m => ({ key: fullName(m), member: m })));

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected checked(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  private setLots(lots: WorkPackage[]): void {
    this.changed.emit({ ...this.project(), lots });
  }

  protected setLot(i: number, change: Partial<WorkPackage>): void {
    this.setLots(this.project().lots.map((l, j) => (j === i ? { ...l, ...change } : l)));
  }

  protected setProgress(i: number, raw: string): void {
    const n = raw === '' ? null : Math.round(Number(raw));
    this.setLot(i, { avancement: n === null || Number.isNaN(n) ? null : n });
  }

  protected addLot(): void {
    const lots = this.project().lots;
    this.setLots([...lots, { id: newId(), code: `WP${lots.length + 1}`, titre: '', debut: null, fin: null, avancement: null, livrables: [] }]);
  }

  protected removeLot(i: number): void {
    this.setLots(this.project().lots.filter((_, j) => j !== i));
  }

  protected setDeliverable(i: number, k: number, change: Partial<Deliverable>): void {
    const lot = this.project().lots[i];
    this.setLot(i, { livrables: lot.livrables.map((d, j) => (j === k ? { ...d, ...change } : d)) });
  }

  protected setOwner(i: number, k: number, key: string): void {
    const m = this.people().find(p => p.key === key)?.member;
    this.setDeliverable(i, k, { responsable: m ? { prenom: m.prenom, nom: m.nom, photoUrl: m.photoUrl } : null });
  }

  protected ownerKey(d: Deliverable): string {
    return d.responsable ? fullName(d.responsable) : '';
  }

  protected addDeliverable(i: number): void {
    const lot = this.project().lots[i];
    const d: Deliverable = {
      id: newId(), titre: '', echeance: null, statut: 'A_FAIRE', avancement: null, responsable: null, public: true, piecesJointes: 0, commentaires: 0,
    };
    this.setLot(i, { livrables: [...lot.livrables, d] });
  }

  protected removeDeliverable(i: number, k: number): void {
    const lot = this.project().lots[i];
    this.setLot(i, { livrables: lot.livrables.filter((_, j) => j !== k) });
  }
}
