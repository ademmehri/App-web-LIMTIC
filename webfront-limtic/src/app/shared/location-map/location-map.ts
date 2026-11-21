import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, ViewEncapsulation, afterNextRender, computed,
  inject, input, signal, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Icon } from '../icon/icon';
import { GeoPoint } from '../../models/event.model';

/**
 * Carte OpenStreetMap (Leaflet, sans clé d'API) avec un marqueur.
 * Leaflet n'est chargé que dans le navigateur, quand la carte devient visible.
 * Sans coordonnées, seule l'adresse est affichée (aucune position n'est devinée).
 */
/** Feuille de styles Leaflet, publiée à part (angular.json, `inject: false`) et chargée avec la première carte. */
export function loadLeafletStyles(doc: Document): void {
  if (doc.getElementById('leaflet-css')) return;
  const link = doc.createElement('link');
  link.id = 'leaflet-css';
  link.rel = 'stylesheet';
  link.href = 'leaflet.css';
  doc.head.appendChild(link);
}

@Component({
  selector: 'app-location-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="location-map" [class.location-map--compact]="compact()">
      @if (point()) {
        <div #canvas class="location-map__canvas" role="img" [attr.aria-label]="'Carte : ' + (address() || label())">
          @if (!ready()) { <span class="location-map__loading">Carte</span> }
        </div>
      } @else {
        <div class="location-map__address">
          <app-icon name="pin" [size]="20" />
          <p>{{ address() || 'Adresse non communiquée.' }}</p>
        </div>
      }
      @if (directions(); as href) {
        <a class="location-map__btn" [href]="href" target="_blank" rel="noopener">
          <app-icon name="external" [size]="16" /> Itinéraire <span class="visually-hidden">(nouvel onglet)</span>
        </a>
      }
    </div>
  `,
  styleUrls: ['./location-map.css'],
})
export class LocationMap {
  readonly point = input<GeoPoint | null>(null);
  readonly label = input('LIMTIC');
  readonly address = input<string | null>(null);
  readonly compact = input(false);

  private readonly canvas = viewChild<ElementRef<HTMLElement>>('canvas');
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly ready = signal(false);

  /** Itinéraire dans le service de cartes du visiteur (OpenStreetMap). */
  protected readonly directions = computed(() => {
    const p = this.point();
    if (p) return `https://www.openstreetmap.org/directions?route=%3B${p.lat}%2C${p.lng}`;
    const a = this.address();
    return a ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(a)}` : null;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.canvas()?.nativeElement;
      const p = this.point();
      if (!this.isBrowser || !el || !p) return;
      let map: { remove(): void } | null = null;
      const io = new IntersectionObserver(async ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        loadLeafletStyles(el.ownerDocument);
        const L = await import('leaflet');
        const m = L.map(el, { scrollWheelZoom: false, attributionControl: true }).setView([p.lat, p.lng], 16);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>',
        }).addTo(m);
        const icon = L.divIcon({ className: 'location-map__marker', html: '<span></span>', iconSize: [28, 28], iconAnchor: [14, 28] });
        L.marker([p.lat, p.lng], { icon, title: this.label(), keyboard: false }).addTo(m);
        map = m;
        this.ready.set(true);
      }, { rootMargin: '200px' });
      io.observe(el);
      destroyRef.onDestroy(() => { io.disconnect(); map?.remove(); });
    });
  }
}
