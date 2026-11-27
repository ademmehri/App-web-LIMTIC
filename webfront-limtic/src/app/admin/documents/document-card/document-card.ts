import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { DocumentDto } from '../../../models/document.model';
import { Icon } from '../../../shared/icon/icon';
import { DocumentActionKey, menuItemsFor } from '../document-actions';
import {
  displayTitle, isProcessing, splitAuthors, visibilityIcon, visibilitySummary,
} from '../document-format';
import { DocumentMenu } from '../document-menu/document-menu';
import { DocumentStatus } from '../document-status/document-status';
import { DocumentThumbnail } from '../document-thumbnail/document-thumbnail';

/** Carte d'un document : aperçu, titre, statut, visibilité ; actions au survol et au focus. */
@Component({
  selector: 'app-document-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, DocumentMenu, DocumentStatus, DocumentThumbnail],
  templateUrl: './document-card.html',
  styleUrl: './document-card.css',
})
export class DocumentCard {
  readonly doc = input.required<DocumentDto>();
  /** Statut changé depuis le dernier rafraîchissement : légère mise en avant. */
  readonly changed = input(false);

  readonly action = output<DocumentActionKey>();

  protected readonly title = computed(() => displayTitle(this.doc()));
  protected readonly processing = computed(() => isProcessing(this.doc()));
  protected readonly meta = computed(() => {
    const d = this.doc();
    const authors = splitAuthors(d.auteurs);
    const first = authors[0] ? (authors.length > 1 ? `${authors[0]} et al.` : authors[0]) : null;
    return [d.annee, first].filter(Boolean).join(' · ') || (this.processing() ? 'Extraction des métadonnées…' : 'Métadonnées à compléter');
  });
  protected readonly visibility = computed(() => visibilitySummary(this.doc()));
  protected readonly visibilityIcon = computed(() => visibilityIcon(this.doc()));
  protected readonly menu = computed(() => menuItemsFor(this.doc(), 'list'));
  protected readonly thumbReady = computed(() => !this.processing() && this.doc().statut !== 'ECHEC');

  protected run(key: string): void {
    this.action.emit(key as DocumentActionKey);
  }
}
