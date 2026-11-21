import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { SiteSettingsService } from '../../../services/site-settings.service';
import { AuthService } from '../../../services/auth-service';
import { Icon } from '../../../shared/icon/icon';
import { AdminAccess, AdminRole } from '../../core/admin-access.service';
import { menuFor } from '../../core/admin-nav';
import { AdminStore } from '../../core/admin-store.service';

const ROLE_LABEL: Record<AdminRole, string> = {
  admin: 'Administrateur',
  director: 'Directeur du laboratoire',
  researcher: 'Chercheur',
};

@Component({
  selector: 'app-admin-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, Icon],
  templateUrl: './admin-sidebar.html',
  styleUrls: ['./admin-sidebar.css', './admin-sidebar-account.css'],
  host: { '[class.is-collapsed]': 'collapsed()' },
})
export class AdminSidebar {
  private readonly auth = inject(AuthService);
  private readonly access = inject(AdminAccess);
  protected readonly store = inject(AdminStore);

  readonly collapsed = input(false);
  readonly toggle = output<void>();
  readonly navigate = output<void>();

  protected readonly site = inject(SiteSettingsService);
  protected readonly sections = computed(() => menuFor(this.access.role()));

  protected readonly fullName = computed(() => {
    const u = this.auth.user();
    return u ? `${u.prenom ?? ''} ${u.nom ?? ''}`.trim() || u.email : '';
  });
  protected readonly initials = computed(() => {
    const u = this.auth.user();
    return `${u?.prenom?.[0] ?? ''}${u?.nom?.[0] ?? ''}`.toUpperCase() || '?';
  });
  protected readonly roleLabel = computed(() => {
    const role = this.access.role();
    return role ? ROLE_LABEL[role] : '';
  });

  protected logout(): void {
    this.auth.deconnecter();
  }
}
