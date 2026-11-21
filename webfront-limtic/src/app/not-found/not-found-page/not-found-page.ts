import { ChangeDetectionStrategy, Component, DestroyRef, RESPONSE_INIT, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { Icon } from '../../shared/icon/icon';
import { DeskLamp } from '../desk-lamp/desk-lamp';

/** Page introuvable (route `**`) : statut HTTP 404 au rendu serveur, page non indexée. */
@Component({
  selector: 'app-not-found-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter, Icon, DeskLamp],
  templateUrl: './not-found-page.html',
  styleUrl: './not-found-page.css',
})
export class NotFoundPage {
  private readonly router = inject(Router);
  protected readonly query = signal('');

  protected readonly links = [
    { label: 'Chercheurs', path: '/chercheurs' },
    { label: 'Publications', path: '/publications' },
    { label: 'Événements', path: '/evenements' },
    { label: 'Contact', path: '/contact' },
  ];

  constructor() {
    const response = inject(RESPONSE_INIT, { optional: true });
    if (response) response.status = 404;
    const meta = inject(Meta);
    inject(Title).setTitle('Page introuvable — LIMTIC');
    meta.updateTag({ name: 'robots', content: 'noindex' });
    meta.updateTag({ name: 'description', content: 'Cette page n’existe pas ou a été déplacée.' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));
  }

  protected search(): void {
    const q = this.query().trim();
    this.router.navigate(['/publications'], { queryParams: q ? { q } : {} });
  }
}
