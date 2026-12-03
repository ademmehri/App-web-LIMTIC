import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon, IconName } from '../../shared/icon/icon';
import { SiteContact } from '../../models/site-settings.model';

interface InfoCard {
  id: string;
  icon: IconName;
  label: string;
  value: string;
  href: string;
  external: boolean;
}

/** Coordonnées du laboratoire, issues des paramètres généraux (seules les valeurs renseignées). */
@Component({
  selector: 'app-contact-info-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <ul class="cards">
      @for (c of cards(); track c.id) {
        <li>
          @if (c.href) {
            <a class="card" [href]="c.href" [attr.target]="c.external ? '_blank' : null" [attr.rel]="c.external ? 'noopener' : null">
              <span class="card__icon"><app-icon [name]="c.icon" [size]="20" /></span>
              <span class="card__text">
                <span class="card__label">{{ c.label }}</span>
                <span class="card__value">{{ c.value }}</span>
              </span>
              <span class="card__go" aria-hidden="true"><app-icon name="arrow" [size]="16" /></span>
              @if (c.external) { <span class="visually-hidden">(nouvel onglet)</span> }
            </a>
          } @else {
            <div class="card">
              <span class="card__icon"><app-icon [name]="c.icon" [size]="20" /></span>
              <span class="card__text">
                <span class="card__label">{{ c.label }}</span>
                <span class="card__value">{{ c.value }}</span>
              </span>
            </div>
          }
        </li>
      }
    </ul>
    @if (networks().length) {
      <div class="follow">
        <p class="follow__label">Suivez-nous</p>
        <ul class="follow__list">
          @for (n of networks(); track n.key) {
            <li><a class="follow__btn limtic-tip" [href]="n.url" target="_blank" rel="noopener" [attr.data-tip]="n.label"><span aria-hidden="true">{{ n.mono }}</span><span class="visually-hidden">{{ n.label }} (nouvel onglet)</span></a></li>
          }
        </ul>
      </div>
    }
  `,
  styleUrl: './contact-info-cards.css',
})
export class ContactInfoCards {
  readonly contact = input<SiteContact | null>(null);
  /** Adresse complète sur une ligne (rue, code postal, ville, pays). */
  readonly address = input<string | null>(null);
  /** Réseaux renseignés et visibles. */
  readonly networks = input<{ key: string; label: string; mono: string; url: string }[]>([]);

  protected readonly cards = computed<InfoCard[]>(() => {
    const s = this.contact();
    if (!s) return [];
    const adresse = this.address();
    const cards: InfoCard[] = [];
    if (s.email) cards.push({ id: 'email', icon: 'mail', label: 'Écrivez-nous', value: s.email, href: `mailto:${s.email}`, external: false });
    if (s.telephone) {
      cards.push({ id: 'tel', icon: 'phone', label: 'Appelez-nous', value: s.telephone, href: `tel:${s.telephone.replace(/[^\d+]/g, '')}`, external: false });
    }
    if (adresse) {
      const href = s.coordonnees
        ? `https://www.openstreetmap.org/?mlat=${s.coordonnees.lat}&mlon=${s.coordonnees.lng}#map=17/${s.coordonnees.lat}/${s.coordonnees.lng}`
        : `https://www.openstreetmap.org/search?query=${encodeURIComponent(adresse)}`;
      cards.push({ id: 'adresse', icon: 'pin', label: 'Où nous trouver', value: adresse, href, external: true });
    }
    if (s.horaires) cards.push({ id: 'horaires', icon: 'clock', label: 'Horaires d’ouverture', value: s.horaires, href: '', external: false });
    return cards;
  });
}
