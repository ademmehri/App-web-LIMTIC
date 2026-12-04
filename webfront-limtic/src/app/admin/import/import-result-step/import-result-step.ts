import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ImportIssue, ImportRejection, ImportTask } from '../../../models/import.model';
import { Icon } from '../../../shared/icon/icon';
import { formatDateTime } from '../../audit/audit-labels';
import { TARGETS } from '../../core/entity-fields';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { downloadBlob, toCsv, today } from '../../ui/csv';

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Étape 4 : progression de l'import, puis compte rendu, rejets, annulation possible pendant 24 h. */
@Component({
  selector: 'app-import-result-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink, ConfirmDialog],
  templateUrl: './import-result-step.html',
  styleUrls: ['../import-step.css', './import-result-step.css', './import-result-report.css'],
})
export class ImportResultStep {
  /** `null` : lancement en cours. */
  readonly task = input<ImportTask | null>(null);
  readonly fileName = input('');
  /** Le tableau d'administration existe pour ce type (bouton « Voir les fiches importées »). */
  readonly canView = input(true);
  readonly staff = input(false);
  readonly cancelled = input(false);
  readonly cancelling = input(false);
  /** Problèmes relevés à la vérification : motif des lignes écartées. */
  readonly issues = input<ImportIssue[]>([]);

  readonly viewImported = output<void>();
  readonly newImport = output<void>();
  readonly cancelImport = output<void>();
  readonly back = output<void>();

  protected readonly confirm = signal(false);

  protected readonly summary = computed(() => this.task()?.compteRendu ?? null);
  /** Lignes écartées à la vérification (BUG-09), avec le motif de la première erreur relevée. */
  protected readonly ignored = computed<ImportRejection[]>(() => {
    const errors = this.issues().filter(i => i.niveau === 'ERREUR');
    return (this.summary()?.ignorees ?? []).map(l => ({
      ...l, message: errors.find(i => i.type === l.type && i.ligne === l.ligne)?.message ?? 'Erreur relevée à la vérification',
    }));
  });
  protected readonly percent = computed(() => this.task()?.progression ?? 0);
  protected readonly announce = computed(() => {
    const t = this.task();
    if (!t) return 'Lancement de l’import';
    if (t.statut === 'TERMINEE') return 'Import terminé';
    return `Import en cours : ${Math.floor(t.progression / 25) * 25} %`;
  });
  protected readonly sentence = computed(() => {
    const s = this.summary();
    if (!s) return '';
    const ignored = this.ignored().length;
    const base = `${plural(s.creees, 'fiche créée', 'fiches créées')}, ${plural(s.misesAJour, 'mise à jour', 'mises à jour')}, ${plural(s.rejetees, 'ligne rejetée', 'lignes rejetées')}`;
    return ignored ? `${base}, ${plural(ignored, 'ligne écartée à la vérification', 'lignes écartées à la vérification')}.` : `${base}.`;
  });
  protected readonly until = computed(() => formatDateTime(this.summary()?.annulableJusqua));
  protected readonly canCancel = computed(() => {
    const s = this.summary();
    return !!s?.annulableJusqua && Date.parse(s.annulableJusqua) > Date.now() && s.creees > 0 && !this.cancelled();
  });

  protected typeLabel(t: keyof typeof TARGETS): string {
    return TARGETS[t]?.label ?? t;
  }

  protected confirmCancel(): void {
    this.confirm.set(false);
    this.cancelImport.emit();
  }

  protected downloadReport(): void {
    const s = this.summary();
    if (!s) return;
    const rows: string[][] = [
      ['Fichier', this.fileName()],
      ['Import n°', String(s.importId)],
      ['Date', formatDateTime(new Date().toISOString())],
      ['Fiches créées', String(s.creees)],
      ['Fiches mises à jour', String(s.misesAJour)],
      ['Lignes rejetées', String(s.rejetees)],
      ['Lignes écartées à la vérification', String(this.ignored().length)],
      [],
      ['Ligne', 'Type de données', 'Motif du rejet'],
      ...s.rejets.map(r => [String(r.ligne), this.typeLabel(r.type), r.message]),
      ...this.ignored().map(r => [String(r.ligne), this.typeLabel(r.type), `Écartée à la vérification : ${r.message}`]),
    ];
    downloadBlob(toCsv(['Compte rendu de l’import', ''], rows), `compte-rendu-import-${s.importId}-${today()}.csv`);
  }
}
