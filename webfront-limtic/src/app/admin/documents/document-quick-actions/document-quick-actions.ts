import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon, IconName } from '../../../shared/icon/icon';

type Tone = 'green' | 'amber' | 'red' | 'teal';

interface QuickAction {
  key: 'upload' | 'review' | 'failures' | 'search';
  title: string;
  text: string;
  icon: IconName;
  tone: Tone;
  link?: string;
}

/** Quatre raccourcis en tête de la liste des documents. */
@Component({
  selector: 'app-document-quick-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <ul class="qa" role="list">
      @for (a of actions(); track a.key) {
        <li>
          @if (a.link) {
            <a class="qa__item" [routerLink]="a.link">
              <span class="qa__icon" [class]="'qa__icon is-' + a.tone"><app-icon [name]="a.icon" [size]="18" /></span>
              <span class="qa__text"><strong>{{ a.title }}</strong><span>{{ a.text }}</span></span>
            </a>
          } @else {
            <button type="button" class="qa__item" (click)="pick.emit(a.key)">
              <span class="qa__icon" [class]="'qa__icon is-' + a.tone"><app-icon [name]="a.icon" [size]="18" /></span>
              <span class="qa__text"><strong>{{ a.title }}</strong><span>{{ a.text }}</span></span>
            </button>
          }
        </li>
      }
    </ul>
  `,
  styleUrl: './document-quick-actions.css',
})
export class DocumentQuickActions {
  /** `null` : compteurs pas encore chargés. */
  readonly toReview = input<number | null>(null);
  readonly failures = input<number | null>(null);

  readonly pick = output<'review' | 'failures' | 'search' | 'upload'>();

  protected readonly actions = computed<QuickAction[]>(() => {
    const n = (v: number | null) => (v === null ? '' : ` (${v})`);
    const review = this.toReview();
    const failures = this.failures();
    return [
      { key: 'upload', title: 'Téléverser des PDF', text: 'Ajouter des articles, thèses ou rapports', icon: 'fileUp', tone: 'green', link: '/admin/documents/televerser' },
      {
        key: 'review', title: `À vérifier${n(review)}`, icon: 'check', tone: 'amber',
        text: review ? 'Relire les métadonnées extraites' : 'Aucun document en attente',
      },
      {
        key: 'failures', title: `Échecs à traiter${n(failures)}`, icon: 'alert', tone: 'red',
        text: failures ? 'Extraction impossible, à reprendre' : 'Aucun échec d’extraction',
      },
      { key: 'search', title: 'Recherche documentaire', text: 'Chercher dans les publications du site', icon: 'search', tone: 'teal', link: '/publications' },
    ];
  });
}
