import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { HERO_SLIDES } from '../../data/hero-slides';
import { SiteSettingsService } from '../../services/site-settings.service';

/**
 * Politique de confidentialité et crédits photos (/confidentialite, /confidentialite#credits).
 * N'énonce que ce que le site fait réellement ; durée de conservation et contact lus dans les paramètres.
 */
@Component({
  selector: 'app-legal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter],
  templateUrl: './legal-page.html',
  styleUrl: './legal-page.css',
})
export class LegalPage {
  protected readonly site = inject(SiteSettingsService);
  protected readonly credits = HERO_SLIDES.map(s => ({ caption: s.caption, ...s.credit }));
  protected readonly months = computed(() => this.site.settings().conservationMessagesMois);

  constructor() {
    inject(Title).setTitle('Confidentialité et crédits — LIMTIC');
    inject(Meta).updateTag({ name: 'description', content: 'Données personnelles collectées par le site du LIMTIC, durée de conservation, droits et crédits des photographies.' });
  }
}
