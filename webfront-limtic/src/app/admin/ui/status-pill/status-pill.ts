import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type PillTone = 'success' | 'forest' | 'info' | 'teal' | 'warning' | 'danger' | 'neutral';

/** Statuts connus du back-office : libellé et teinte. */
const KNOWN: Record<string, [string, PillTone]> = {
  EN_COURS: ['En cours', 'info'],
  SOUTENU: ['Soutenu', 'success'],
  DIPLOME: ['Diplômé', 'success'],
  VALIDE: ['Validé', 'success'],
  PUBLIEE: ['Validée', 'success'],
  EN_ATTENTE: ['En attente', 'warning'],
  SOUMIS: ['À valider', 'warning'],
  REJETEE: ['Rejetée', 'danger'],
  BROUILLON: ['Brouillon', 'neutral'],
  ARCHIVE: ['Archivé', 'neutral'],
  ACTIF: ['Actif', 'success'],
  INACTIF: ['Désactivé', 'danger'],
  A_VENIR: ['À venir', 'info'],
  PASSE: ['Passé', 'neutral'],
  NON_LU: ['Non lu', 'warning'],
  LU: ['Lu', 'neutral'],
  TRAITE: ['Traité', 'success'],
};

/** Pastille de statut aux couleurs de la charte. `label`/`tone` remplacent la correspondance par défaut. */
@Component({
  selector: 'app-status-pill',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="bo-pill" [class]="'bo-pill--' + resolved().tone">{{ resolved().label }}</span>`,
  host: { class: 'status-pill' },
})
export class StatusPill {
  readonly status = input<string>('');
  readonly label = input<string | null>(null);
  readonly tone = input<PillTone | null>(null);

  protected readonly resolved = computed(() => {
    const [label, tone] = KNOWN[this.status()] ?? [this.status(), 'neutral' as PillTone];
    return { label: this.label() ?? label, tone: this.tone() ?? tone };
  });
}
