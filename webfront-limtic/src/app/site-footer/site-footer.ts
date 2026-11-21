import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SiteSettingsService } from '../services/site-settings.service';
import { CONTACT_LINK, PRIVACY_LINK } from '../data/site-links';
import { TUTELLES } from '../data/partners';
import { Icon } from '../shared/icon/icon';

/** Tracés des réseaux dont le pictogramme est connu ; les autres affichent leur sigle. */
const PATHS: Partial<Record<string, string>> = {
  researchgate: 'M19.586 0H4.414A4.414 4.414 0 0 0 0 4.414v15.172A4.414 4.414 0 0 0 4.414 24h15.172A4.414 4.414 0 0 0 24 19.586V4.414A4.414 4.414 0 0 0 19.586 0zM12 5.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm1 2v2.5H15v2h-2v2h-2v-2H9v-2h2V9.5z',
  linkedin: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  github: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
};

type ColumnKey = 'lab' | 'research' | 'contact';

/**
 * Pied de page commun aux pages publiques : bandeau « Collaborer avec le LIMTIC », quatre colonnes
 * et barre du bas. Présentation, coordonnées, réseaux et logo viennent de SiteSettingsService.
 * Sous 768 px, les colonnes de liens se replient.
 */
@Component({
  selector: 'app-site-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './site-footer.html',
  styleUrls: ['./site-footer.css', './site-footer-columns.css'],
})
export class SiteFooter {
  protected readonly site = inject(SiteSettingsService);
  protected readonly year = new Date().getFullYear();
  protected readonly paths = PATHS;
  protected readonly contact = CONTACT_LINK;
  protected readonly privacy = PRIVACY_LINK;
  protected readonly tutelles = TUTELLES;
  protected readonly open = signal<ReadonlySet<ColumnKey>>(new Set());

  /** Logo pour fond sombre s'il existe ; sinon le logo clair sur une pastille blanche. */
  protected readonly logo = computed(() => this.site.logoDark() ?? this.site.logo());
  protected readonly darkLogo = computed(() => !!this.site.logoDark());
  protected readonly address = computed(() => {
    const c = this.site.contact();
    const city = [c.codePostal, c.ville].filter(Boolean).join(' ');
    return [c.adresse, city, c.pays].filter((l): l is string => !!l?.trim());
  });
  protected readonly telHref = computed(() => (this.site.contact().telephone ?? '').replace(/[^\d+]/g, ''));
  protected readonly attachment = computed(() => {
    const i = this.site.identity();
    return [i.etablissement, i.universite].filter(x => x?.trim()).join(', ');
  });

  protected toggle(key: ColumnKey): void {
    this.open.update(s => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }
}
