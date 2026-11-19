import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon, IconName } from '../../shared/icon/icon';
import { ContactSettings } from '../../models/event.model';

interface InfoCard {
  id: string;
  icon: IconName;
  label: string;
  value: string;
  href: string;
  external: boolean;
}

const NETWORKS: { key: keyof ContactSettings['reseaux']; label: string; mono: string }[] = [
  { key: 'linkedin', label: 'LinkedIn', mono: 'in' },
  { key: 'facebook', label: 'Facebook', mono: 'f' },
  { key: 'x', label: 'X', mono: 'X' },
  { key: 'youtube', label: 'YouTube', mono: 'YT' },
  { key: 'github', label: 'GitHub', mono: 'GH' },
];

/** Coordonnées du laboratoire, issues des paramètres généraux (seules les valeurs renseignées). */
@Component({
  selector: 'app-contact-info-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <ul class="cards">
      @for (c of cards(); track c.id) {
        <li>
          <a class="card" [href]="c.href" [attr.target]="c.external ? '_blank' : null" [attr.rel]="c.external ? 'noopener' : null">
            <span class="card__icon"><app-icon [name]="c.icon" [size]="20" /></span>
            <span class="card__text">
              <span class="card__label">{{ c.label }}</span>
              <span class="card__value">{{ c.value }}</span>
            </span>
            <span class="card__go" aria-hidden="true"><app-icon name="arrow" [size]="16" /></span>
            @if (c.external) { <span class="visually-hidden">(nouvel onglet)</span> }
          </a>
        </li>
      }
    </ul>
    @if (networks().length) {
      <div class="follow">
        <p class="follow__label">Suivez-nous</p>
        <ul class="follow__list">
          @for (n of networks(); track n.key) {
            <li><a class="follow__btn limtic-tip" [href]="n.href" target="_blank" rel="noopener" [attr.data-tip]="n.label"
                   [attr.aria-label]="n.label + ' (nouvel onglet)'">{{ n.mono }}</a></li>
          }
        </ul>
      </div>
    }
  `,
  styleUrl: './contact-info-cards.css',
})
export class ContactInfoCards {
  readonly settings = input<ContactSettings | null>(null);

  protected readonly cards = computed<InfoCard[]>(() => {
    const s = this.settings();
    if (!s) return [];
    const cards: InfoCard[] = [];
    if (s.email) cards.push({ id: 'email', icon: 'mail', label: 'Écrivez-nous', value: s.email, href: `mailto:${s.email}`, external: false });
    if (s.telephone) {
      cards.push({ id: 'tel', icon: 'phone', label: 'Appelez-nous', value: s.telephone, href: `tel:${s.telephone.replace(/[^\d+]/g, '')}`, external: false });
    }
    if (s.adresse) {
      const href = s.coordonnees
        ? `https://www.openstreetmap.org/?mlat=${s.coordonnees.lat}&mlon=${s.coordonnees.lng}#map=17/${s.coordonnees.lat}/${s.coordonnees.lng}`
        : `https://www.openstreetmap.org/search?query=${encodeURIComponent(s.adresse)}`;
      cards.push({ id: 'adresse', icon: 'pin', label: 'Où nous trouver', value: s.adresse, href, external: true });
    }
    return cards;
  });

  protected readonly networks = computed(() => {
    const r = this.settings()?.reseaux ?? {};
    return NETWORKS.filter(n => !!r[n.key]).map(n => ({ ...n, href: r[n.key]! }));
  });
}
