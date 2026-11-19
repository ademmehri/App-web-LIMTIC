import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { VISIBILITY_LABEL } from '../../../models/publication-draft.model';
import { PublicationResponse } from '../../../models/publication.model';
import { PublicationService } from '../../../services/publication-service';
import { Icon } from '../../../shared/icon/icon';
import { frDate } from '../../members/format';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { IaAnalysis } from '../ia-analysis/ia-analysis';
import { authorsOf, depositor, kindLabel, venueOf } from '../publication-format';

/** Détail d'une publication en panneau latéral (avec « Analyse IA » pour l'administration). */
@Component({
  selector: 'app-publication-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SidePanel, StatusPill, Icon, IaAnalysis],
  templateUrl: './publication-panel.html',
  styleUrl: './publication-panel.css',
})
export class PublicationPanel {
  private readonly pubs = inject(PublicationService);

  readonly publication = input.required<PublicationResponse>();
  readonly staff = input(false);
  readonly axisNames = input<string[]>([]);

  readonly closed = output<void>();
  readonly accept = output<void>();
  readonly reject = output<void>();
  readonly edit = output<void>();

  protected readonly info = computed(() => {
    const p = this.publication();
    const d = p.details;
    return {
      kind: kindLabel(p),
      venue: venueOf(p),
      authors: authorsOf(p),
      depositor: depositor(p),
      deposited: frDate(p.dateCreation),
      visibility: d?.visibilite ? VISIBILITY_LABEL[d.visibilite].label : null,
      pdf: p.aunFichierPdf || p.nomFichierPdf ? this.pubs.getPdfUrl(p.id) : null,
    };
  });
}
