import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Icon } from '../../../shared/icon/icon';

/** Écran prévu mais pas encore livré (texte fourni par les données de route `upcoming`). */
@Component({
  selector: 'app-upcoming-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <section class="bo-card">
      <div class="bo-empty">
        <span class="bo-empty__icon"><app-icon name="clock" [size]="22" /></span>
        <strong>Écran en préparation</strong>
        <p>{{ text }}</p>
        <a class="bo-btn" routerLink="/admin">Retour au tableau de bord</a>
      </div>
    </section>
  `,
})
export class UpcomingPage {
  protected readonly text: string = inject(ActivatedRoute).snapshot.data['upcoming'] ?? '';
}
