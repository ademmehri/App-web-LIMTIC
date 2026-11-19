import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith, tap } from 'rxjs';

import { AuthService } from '../../../services/auth-service';
import { Icon } from '../../../shared/icon/icon';
import { AdminRouteData } from '../../core/admin-shell';
import { CommandPalette } from '../command-palette/command-palette';
import { NotificationMenu } from '../notification-menu/notification-menu';

@Component({
  selector: 'app-admin-topbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, CommandPalette, NotificationMenu],
  templateUrl: './admin-topbar.html',
  styleUrls: ['./admin-topbar.css', './admin-topbar-menu.css'],
  host: {
    '(document:keydown)': 'onKey($event)',
    '(document:click)': 'onDocClick($event)',
  },
})
export class AdminTopbar {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly titleService = inject(Title);

  readonly menu = output<void>();

  protected readonly searchOpen = signal(false);
  protected readonly profileOpen = signal(false);
  protected readonly isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  protected readonly page = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      startWith(null),
      map(() => this.deepest()),
      tap(d => this.titleService.setTitle(`${d.title} — Administration LIMTIC`)),
    ),
    { initialValue: { title: 'Tableau de bord' } as AdminRouteData },
  );

  protected readonly initials = computed(() => {
    const u = this.auth.user();
    return `${u?.prenom?.[0] ?? ''}${u?.nom?.[0] ?? ''}`.toUpperCase() || '?';
  });
  protected readonly firstName = computed(() => this.auth.user()?.prenom ?? '');

  protected onKey(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.searchOpen.set(true);
    } else if (e.key === 'Escape' && this.profileOpen()) {
      this.profileOpen.set(false);
      this.host.nativeElement.querySelector<HTMLElement>('.profile__btn')?.focus();
    }
  }

  protected onDocClick(e: MouseEvent): void {
    const target = e.target as Node;
    const profile = this.host.nativeElement.querySelector('.profile');
    if (this.profileOpen() && profile && !profile.contains(target)) this.profileOpen.set(false);
  }

  protected logout(): void {
    this.profileOpen.set(false);
    this.auth.deconnecter();
  }

  private deepest(): AdminRouteData {
    let r = this.route;
    let data: Partial<AdminRouteData> = {};
    while (r.firstChild) {
      r = r.firstChild;
      data = { ...data, ...(r.snapshot.data as Partial<AdminRouteData>) };
    }
    return { title: data.title ?? 'Tableau de bord', section: data.section };
  }
}
