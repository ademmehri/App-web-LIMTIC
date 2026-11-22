import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subscription, catchError, interval, map, of, startWith, switchMap, takeWhile, tap } from 'rxjs';

import { FileFormat, GenerateRequest, GenerationTask } from '../../models/report.model';
import { ReportService } from '../../services/report.service';
import { ToastService } from '../../shared/toast/toast.service';
import { plural } from './report-format';

/**
 * Génération en cours (une à la fois) : suit la tâche du serveur et continue quand la fenêtre est fermée ;
 * un toast prévient quand les fichiers sont prêts. `done` change à chaque version produite.
 */
@Injectable({ providedIn: 'root' })
export class ReportGeneration {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private poll: Subscription | null = null;

  readonly task = signal<GenerationTask | null>(null);
  readonly done = signal(0);
  /** La fenêtre de génération est ouverte : pas de toast, la fenêtre affiche déjà l'état. */
  readonly watching = signal(false);
  readonly running = computed(() => this.task()?.etat === 'EN_COURS');

  start(year: number, req: GenerateRequest, me: string): Observable<void> {
    return this.service.generate(year, req, me).pipe(map(({ tacheId }) => this.follow(tacheId)));
  }

  cancel(): void {
    const t = this.task();
    if (!t || t.etat !== 'EN_COURS') return;
    this.service.cancelTask(t.id).subscribe({ next: x => { this.stop(); this.task.set(x); }, error: () => this.toast.error('L’annulation a échoué.') });
  }

  retry(format: FileFormat): void {
    const t = this.task();
    if (!t) return;
    this.service.retryFile(t.id, format).subscribe({ next: x => { this.task.set(x); if (!this.poll) this.follow(t.id); }, error: () => this.toast.error('La nouvelle tentative a échoué.') });
  }

  /** Oublie la tâche terminée (fenêtre refermée après la fin). */
  clear(): void {
    if (!this.running()) this.task.set(null);
  }

  private follow(id: string): void {
    this.stop();
    this.poll = interval(700).pipe(
      startWith(0),
      switchMap(() => this.service.task(id).pipe(catchError(() => of(null)))),
      tap(t => t && this.task.set(t)),
      takeWhile(t => !t || t.etat === 'EN_COURS', true),
    ).subscribe({ complete: () => this.finished() });
  }

  private finished(): void {
    this.poll = null;
    const t = this.task();
    if (!t || t.etat !== 'TERMINEE') return;
    this.done.update(n => n + 1);
    if (this.watching()) return;
    const n = t.fichiers.filter(f => f.etat === 'PRET').length;
    this.toast.success(`Rapport ${t.annee} : ${plural(n, 'fichier prêt', 'fichiers prêts')} au téléchargement.`, {
      label: 'Voir les rapports', run: () => this.router.navigate(['/admin/rapport', t.annee, 'rapports']),
    });
  }

  private stop(): void {
    this.poll?.unsubscribe();
    this.poll = null;
  }
}
