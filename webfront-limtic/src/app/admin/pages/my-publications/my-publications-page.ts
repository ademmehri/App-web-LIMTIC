import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { MesPublications } from '../../../mes-publications/mes-publications';
import { SoumettrePublication } from '../../../soumettre-publication/soumettre-publication';
import { ToastService } from '../../../shared/toast/toast.service';
import { AdminStore } from '../../core/admin-store.service';

/** « Mes publications » du chercheur, avec le panneau de soumission (remplacé par l'assistant en partie 2). */
@Component({
  selector: 'app-my-publications-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MesPublications, SoumettrePublication],
  template: `
    <app-mes-publications [refreshTrigger]="refresh()" (soumettre)="submitting.set(true)" />
    @if (submitting()) {
      <app-soumettre-publication (fermer)="close()" (soumis)="submitted()" />
    }
  `,
})
export class MyPublicationsPage {
  private readonly store = inject(AdminStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly refresh = signal(0);
  protected readonly submitting = signal(this.route.snapshot.data['submit'] === true);

  protected close(): void {
    this.submitting.set(false);
    if (this.route.snapshot.data['submit']) this.router.navigate(['/admin/mes-publications']);
  }

  protected submitted(): void {
    this.toast.success('Publication soumise : elle sera examinée par l’administration.');
    this.refresh.update(n => n + 1);
    this.store.loadPublications().subscribe();
  }
}
