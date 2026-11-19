import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

import { StorageHelper } from '../../../helpers/storage.helper';
import { AdminShellStyles } from '../../ui/admin-shell-styles';
import { ADMIN_SHELL } from '../../core/admin-shell';
import { AdminStore } from '../../core/admin-store.service';
import { AdminSidebar } from '../admin-sidebar/admin-sidebar';
import { AdminTopbar } from '../admin-topbar/admin-topbar';

const COLLAPSE_KEY = 'limtic_admin_menu_replie';

type Viewport = 'mobile' | 'tablet' | 'desktop';

@Component({
  selector: 'app-admin-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, AdminSidebar, AdminTopbar, AdminShellStyles],
  providers: [{ provide: ADMIN_SHELL, useValue: true }],
  templateUrl: './admin-layout.html',
  styleUrls: ['./admin-layout.css', './admin-layout-tokens.css'],
  host: {
    '[class.is-collapsed]': 'collapsed()',
    '[class.is-drawer-open]': 'drawerOpen()',
    '(keydown.escape)': 'closeDrawer()',
  },
})
export class AdminLayout {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly collapsed = signal(StorageHelper.get(COLLAPSE_KEY) === '1');
  protected readonly drawerOpen = signal(false);
  protected readonly viewport = signal<Viewport>('desktop');

  /** Bureau : au choix ; tablette : icônes sauf menu ouvert ; mobile : tiroir complet. */
  protected readonly sidebarCollapsed = computed(() => {
    const v = this.viewport();
    return v === 'desktop' ? this.collapsed() : v === 'tablet' ? !this.drawerOpen() : false;
  });

  constructor() {
    inject(AdminStore).refresh();
    inject(Router).events.pipe(
      filter(e => e instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.drawerOpen.set(false);
      if (this.isBrowser) this.host.nativeElement.querySelector<HTMLElement>('#bo-main')?.focus({ preventScroll: true });
    });
    if (this.isBrowser) this.watchViewport(inject(DestroyRef));
  }

  private watchViewport(destroyRef: DestroyRef): void {
    const mobile = window.matchMedia('(max-width: 767px)');
    const tablet = window.matchMedia('(max-width: 1199px)');
    const update = () => this.viewport.set(mobile.matches ? 'mobile' : tablet.matches ? 'tablet' : 'desktop');
    update();
    mobile.addEventListener('change', update);
    tablet.addEventListener('change', update);
    destroyRef.onDestroy(() => {
      mobile.removeEventListener('change', update);
      tablet.removeEventListener('change', update);
    });
  }

  protected toggleCollapse(): void {
    if (this.viewport() !== 'desktop') {
      this.drawerOpen.update(v => !v);
      return;
    }
    this.collapsed.update(v => !v);
    StorageHelper.set(COLLAPSE_KEY, this.collapsed() ? '1' : '0');
  }

  protected openDrawer(): void {
    this.drawerOpen.set(true);
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('app-admin-sidebar a')?.focus());
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }
}
