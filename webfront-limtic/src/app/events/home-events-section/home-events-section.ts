import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import { Icon } from '../../shared/icon/icon';
import { RevealDirective } from '../../shared/reveal.directive';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { EventService } from '../../services/event.service';
import { LabEventSummary } from '../../models/event.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { EventCompact } from '../event-compact/event-compact';
import { STATUS_LABEL, TYPE_LABEL, dateBlock, statusOf } from '../event-dates';

/**
 * Accueil : prochain événement en grande carte et trois suivants.
 * Sans événement à venir, la grande carte présente le dernier événement passé.
 */
@Component({
  selector: 'app-home-events-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, RevealDirective, AxisImage, EventCompact],
  templateUrl: './home-events-section.html',
  styleUrl: './home-events-section.css',
})
export class HomeEventsSection {
  protected readonly now = new Date();
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly statusLabel = STATUS_LABEL;

  protected readonly state = toSignal(inject(EventService).featured().pipe(toLoadable()), {
    initialValue: LOADING as Loadable<LabEventSummary[]>,
  });
  private readonly events = computed(() => dataOr(this.state(), [] as LabEventSummary[]));
  protected readonly visible = computed(() => this.state().status === 'loading' || this.events().length > 0);
  protected readonly main = computed(() => this.events()[0] ?? null);
  protected readonly others = computed(() => this.events().slice(1, 4));
  protected readonly mainStatus = computed(() => {
    const m = this.main();
    return m ? statusOf(m, this.now) : null;
  });
  protected readonly mainDate = computed(() => {
    const m = this.main();
    return m ? dateBlock(m.debut) : null;
  });
}
