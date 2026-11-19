import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { LocationMap } from '../../shared/location-map/location-map';
import { ContactService } from '../../services/contact.service';
import { AxisService } from '../../services/axis.service';
import { ContactSettings, ContactSubject } from '../../models/event.model';
import { ContactForm, SUBJECTS } from '../contact-form/contact-form';
import { ContactInfoCards } from '../contact-info-cards/contact-info-cards';

/** Page Contact (/contact?sujet=these&axe=slug). */
@Component({
  selector: 'app-contact-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, FooterComponent, LocationMap, ContactForm, ContactInfoCards],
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
            <app-contact-info-cards class="infos" [settings]="settings()" />
          </div>
          <app-contact-form [subject]="subject()" [axis]="axis()" />
        </div>
        @if (settings(); as s) {
          <!-- Sans coordonnées GPS, l'adresse figure déjà dans les cartes ci-dessus -->
          @if (s.coordonnees) {
            <app-location-map class="map" [point]="s.coordonnees" [address]="s.adresse" label="Institut Supérieur d’Informatique" />
          }
        }
      </div>
    </main>
    <app-footer />
  `,
  styleUrl: './contact-page.css',
})
export class ContactPage {
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { initialValue: null });

  protected readonly settings = toSignal(
    inject(ContactService).settings$.pipe(catchError(() => of(null as ContactSettings | null))),
    { initialValue: null as ContactSettings | null },
  );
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
    inject(Title).setTitle('Contact — LIMTIC');
    inject(Meta).updateTag({
      name: 'description',
      content: 'Contacter le LIMTIC : candidatures en thèse et en mastère, stages, collaborations scientifiques et presse.',
    });
  }
}
