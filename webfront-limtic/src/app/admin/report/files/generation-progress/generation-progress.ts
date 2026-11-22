import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { FileFormat, GenerationTask } from '../../../../models/report.model';
import { formatSize } from '../../../ui/file-dropzone/file-dropzone';
import { plural } from '../../report-format';
import { FormatIcon } from '../format-icon/format-icon';

const STATE = { EN_ATTENTE: 'En attente', EN_COURS: 'Génération…', PRET: 'Prêt', ECHEC: 'Échec', ANNULE: 'Annulé' } as const;

/** Fichiers en cours de production : icône, nom, taille finale, barre de progression et état ; résumé annoncé. */
@Component({
  selector: 'app-generation-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FormatIcon],
  template: `
    <p class="summary" role="status" aria-live="polite">{{ summary() }}</p>
    <ul class="files">
      @for (f of task().fichiers; track f.format) {
        <li class="file" [class]="'file is-' + f.etat">
          <app-format-icon [format]="f.format" [size]="28" />
          <div class="file__text">
            <p class="file__name">{{ f.nom }}</p>
            <p class="file__meta">
              @if (f.taille !== null) { {{ size(f.taille) }} · }
              <span class="state">{{ label[f.etat] }}</span>
              @if (f.erreur) { · {{ f.erreur }} }
            </p>
            @if (f.etat !== 'PRET') {
              <div class="track" role="progressbar" [attr.aria-label]="'Génération de ' + f.nom" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="f.progression">
                <span [class]="'track__fill w' + f.progression"></span>
              </div>
            }
          </div>
          @if (f.etat === 'ECHEC') {
            <button type="button" class="bo-btn bo-btn--sm" (click)="retry.emit(f.format)"><app-icon name="refresh" [size]="14" /> Réessayer</button>
          } @else if (f.etat === 'PRET') {
            <span class="done" aria-hidden="true"><app-icon name="check" [size]="15" /></span>
          } @else {
            <span class="pct">{{ f.progression }} %</span>
          }
        </li>
      }
    </ul>
  `,
  styleUrls: ['../../report-bars.css'],
  styles: `
    :host { display: grid; gap: 12px; }
    .summary { margin: 0; color: var(--limtic-text-muted); font-size: 13.5px; }
    .files { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
    .file { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--bo-line); border-radius: 12px; background: var(--limtic-white); }
    .file.is-PRET { border-color: #CFE5C8; background: #F7FBF5; }
    .file.is-ECHEC { border-color: #F2C4BF; background: #FFF8F7; }
    .file__name { overflow: hidden; margin: 0; font-size: 13.5px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
    .file__meta { margin: 2px 0 0; color: var(--limtic-text-muted); font-size: 12.5px; }
    .is-PRET .state { color: var(--limtic-green-ink); font-weight: 650; }
    .is-ECHEC .state { color: var(--limtic-danger); font-weight: 650; }
    .track { height: 6px; margin-top: 8px; overflow: hidden; border-radius: 3px; background: var(--bo-hover); }
    .track__fill { display: block; height: 100%; border-radius: 3px; background: var(--limtic-dark); transition: width 300ms ease; }
    .is-ECHEC .track__fill { background: var(--limtic-danger); }
    .pct { min-width: 44px; font-size: 13px; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
    .done { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--limtic-green-ink); color: var(--limtic-white); }
    @media (prefers-reduced-motion: reduce) { .track__fill { transition: none; } }
  `,
})
export class GenerationProgress {
  readonly task = input.required<GenerationTask>();
  readonly retry = output<FileFormat>();

  protected readonly label = STATE;
  protected readonly size = formatSize;
  protected readonly summary = computed(() => {
    const t = this.task();
    const ready = t.fichiers.filter(f => f.etat === 'PRET').length;
    const failed = t.fichiers.filter(f => f.etat === 'ECHEC').length;
    if (t.etat === 'ANNULEE') return 'Génération annulée : aucun fichier n’a été enregistré.';
    if (t.etat === 'TERMINEE') return `Génération terminée : ${plural(ready, 'fichier prêt', 'fichiers prêts')} au téléchargement.`;
    return `${ready} fichier${ready > 1 ? 's' : ''} sur ${t.fichiers.length} prêt${ready > 1 ? 's' : ''}${failed ? `, ${failed} en échec` : ''}. La génération continue si vous fermez cette fenêtre.`;
  });
}
