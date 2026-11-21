import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { Icon } from '../../shared/icon/icon';
import { SiteSettingsService } from '../../services/site-settings.service';
import CREDITS from '../../../assets/credits.json';

interface PhotoCredit {
  fichier: string;
  titre: string;
  auteur: string;
  lienAuteur: string;
  source: string;
  plateforme: string;
  licence: string;
  lienLicence: string;
  pages: string[];
}

interface Software {
  nom: string;
  role: string;
  licence: string;
  url: string;
  version?: string;
}

interface CreditsFile {
  photos: PhotoCredit[];
  logiciels: { front: Software[]; back: Software[]; ia: Software[] };
}

const DATA = CREDITS as CreditsFile;

/**
 * Crédits (/credits) : photographies (grille filtrable par page du site), cartographie, logiciels libres
 * et logos. Généré à partir de `src/assets/credits.json` (logiciels : `npm run credits`).
 */
@Component({
  selector: 'app-credits-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter, Icon],
  templateUrl: './credits-page.html',
  styleUrls: ['./credits-page.css', './credits-software.css'],
})
export class CreditsPage {
  protected readonly site = inject(SiteSettingsService);
  protected readonly photos = DATA.photos;
  protected readonly software = [
    { titre: 'Site web', items: DATA.logiciels.front },
    { titre: 'Serveur et données', items: DATA.logiciels.back },
    { titre: 'Intelligence artificielle, exécutée sur le serveur du laboratoire', items: DATA.logiciels.ia },
  ];
  protected readonly pages = [...new Set(DATA.photos.flatMap(p => p.pages))].sort((a, b) => a.localeCompare(b, 'fr'));
  protected readonly page = signal('');
  protected readonly shown = computed(() => {
    const p = this.page();
    return p ? this.photos.filter(x => x.pages.includes(p)) : this.photos;
  });

  constructor() {
    inject(Title).setTitle('Crédits — LIMTIC');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Auteurs des photographies, cartographie OpenStreetMap, logiciels libres et logos utilisés sur le site du LIMTIC.',
    });
  }
}
