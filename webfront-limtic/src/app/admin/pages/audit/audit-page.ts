import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { catchError, of } from 'rxjs';

import { AuditPage as AuditPageData } from '../../../models/audit.model';
import { AuditService } from '../../../services/audit.service';
import { Icon } from '../../../shared/icon/icon';
import { fromAudit } from '../dashboard/dashboard-stats';

const SIZE = 20;
const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

@Component({
  selector: 'app-audit-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './audit-page.html',
  styleUrl: './audit-page.css',
})
export class AuditPage {
  private readonly service = inject(AuditService);

  protected readonly page = signal(0);
  protected readonly data = signal<AuditPageData | null | undefined>(undefined);
  protected readonly rows = computed(() => {
    const d = this.data();
    return d ? fromAudit(d.items).map((r, i) => ({ ...r, when: DATE.format(new Date(d.items[i].date)) })) : [];
  });
  protected readonly pages = computed(() => Math.max(1, Math.ceil((this.data()?.total ?? 0) / SIZE)));

  constructor() {
    this.load(0);
  }

  protected load(page: number): void {
    this.page.set(page);
    this.data.set(undefined);
    this.service.page(page, SIZE).pipe(catchError(() => of(null))).subscribe(d => this.data.set(d));
  }
}
