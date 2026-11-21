import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { LocationMap } from '../../shared/location-map/location-map';
import { SiteSettingsService } from '../../services/site-settings.service';
import { AxisService } from '../../services/axis.service';
import { ContactSubject } from '../../models/event.model';
import { ContactForm, SUBJECTS } from '../contact-form/contact-form';
import { ContactInfoCards } from '../contact-info-cards/contact-info-cards';

/** Page Contact (/contact?sujet=these&axe=slug). */
@Component({
  selector: 'app-contact-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter, LocationMap, ContactForm, ContactInfoCards],
  template: `
    <app-navbar />
    <main class="page" id="contenu">
      <div class="wrap">
        <div class="cols">
          <div class="cols__intro">
            <nav class="crumbs" aria-label="Fil d’Ariane">
              <a routerLink="/home">Accueil</a><span aria-hidden="true">/</span><span aria-current="page">Contact</span>
            </nav>
            <h1 class="title">Contactez le laboratoire</h1>
            <p class="lead">Une question, une collaboration, une candidature ? Écrivez-nous.</p>
            <app-contact-info-cards class="infos" [contact]="site.contact()" [address]="site.address()" [networks]="site.networks()" />
          </div>
          <app-contact-form [subject]="subject()" [axis]="axis()" />
        </div>
        @if (site.contact().coordonnees; as point) {
          <app-location-map class="map" [point]="point" [address]="site.address()" [label]="site.identity().etablissement" />
        }
      </div>
    </main>
    <app-site-footer />
  `,
  styleUrl: './contact-page.css',
})
export class ContactPage {
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { initialValue: null });

  protected readonly site = inject(SiteSettingsService);
  protected readonly subject = computed<ContactSubject | ''>(() => {
    const s = this.params()?.get('sujet') ?? '';
    return SUBJECTS.some(x => x.value === s) ? (s as ContactSubject) : '';
  });
  private readonly axes = toSignal(
    inject(AxisService).list().pipe(map(d => d.axes), catchError(() => of([]))),
    { initialValue: [] },
  );
  protected readonly axis = computed(() => {
    const slug = this.params()?.get('axe');
    const a = slug ? this.axes().find(x => x.slug === slug) : null;
    return a ? { slug: a.slug, nom: a.nom } : null;
  });

  constructor() {
    const acronyme = this.site.identity().acronyme;
    inject(Title).setTitle(`Contact — ${acronyme}`);
    inject(Meta).updateTag({
      name: 'description',
      content: `Contacter le ${acronyme} : candidatures en thèse et en mastère, stages, collaborations scientifiques et presse.`,
    });
  }
}
