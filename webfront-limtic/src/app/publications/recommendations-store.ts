import { Injectable, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { map, of, switchMap } from 'rxjs';

import { AuthService } from '../services/auth-service';
import { ProfileModalService } from '../services/profile-modal.service';
import { PublicationRecommandee, RecommandationService } from '../services/recommandationservice';
import { LOADING, Loadable, toLoadable } from '../researchers/loadable';

/**
 * Recommandations IA de l'utilisateur connecté (GET /api/ia/recommander),
 * partagées par l'accueil et la colonne de droite des résultats.
 * Rechargées après un changement des domaines d'intérêt.
 */
@Injectable()
export class RecommendationsStore {
  private readonly auth = inject(AuthService);
  private readonly service = inject(RecommandationService);
  private readonly modal = inject(ProfileModalService);
  private readonly manual = signal(0);

  readonly logged = this.auth.isLogged;
  readonly firstName = computed(() => this.auth.user()?.prenom?.trim() || '');

  private readonly trigger = computed(() => ({
    logged: this.logged(), saved: this.modal.saved(), manual: this.manual(),
  }));

  readonly state = toSignal(
    toObservable(this.trigger).pipe(
      switchMap(t => t.logged
        ? this.service.recommanderPublications().pipe(map(r => r.recommandations ?? []), toLoadable())
        : of({ status: 'ok', data: [] } as Loadable<PublicationRecommandee[]>)),
    ),
    { initialValue: LOADING as Loadable<PublicationRecommandee[]> },
  );

  refresh(): void {
    this.manual.update(n => n + 1);
  }

  editInterests(): void {
    this.modal.open();
  }
}
