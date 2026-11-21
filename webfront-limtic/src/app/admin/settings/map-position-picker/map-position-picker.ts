import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, ViewEncapsulation, afterNextRender, effect, inject,
  model, signal, untracked, viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { Map as LeafletMap, Marker } from 'leaflet';

import { GeoPoint } from '../../../models/event.model';
import { Icon } from '../../../shared/icon/icon';
import { loadLeafletStyles } from '../../../shared/location-map/location-map';

/** Vue d'ensemble de la Tunisie quand aucune position n'est enregistrée (aucun marqueur n'est posé). */
const OVERVIEW: [number, number] = [34.2, 9.6];
const round = (n: number) => Math.round(n * 1e6) / 1e6;

let seq = 0;

/**
 * Position du laboratoire sur une carte OpenStreetMap : clic pour poser le marqueur, glisser
 * pour le déplacer, latitude et longitude modifiables. Leaflet n'est chargé que dans le navigateur.
 */
@Component({
  selector: 'app-map-position-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [Icon],
  templateUrl: './map-position-picker.html',
  styleUrl: './map-position-picker.css',
})
export class MapPositionPicker {
  protected readonly id = `mpp-${++seq}`;
  readonly point = model<GeoPoint | null>(null);

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly ready = signal(false);
  protected readonly lat = signal('');
  protected readonly lng = signal('');
  protected readonly error = signal('');

  private map: LeafletMap | null = null;
  private marker: Marker | null = null;
  private leaflet: typeof import('leaflet') | null = null;

  constructor() {
    effect(() => {
      const p = this.point();
      untracked(() => {
        if (p) { this.lat.set(String(p.lat)); this.lng.set(String(p.lng)); }
        this.syncMarker(p);
      });
    });

    const destroyRef = inject(DestroyRef);
    afterNextRender(async () => {
      if (!this.isBrowser) return;
      const el = this.canvas().nativeElement;
      loadLeafletStyles(el.ownerDocument);
      const L = await import('leaflet');
      this.leaflet = L;
      const p = this.point();
      const map = L.map(el, { scrollWheelZoom: false }).setView(p ? [p.lat, p.lng] : OVERVIEW, p ? 16 : 6);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>',
      }).addTo(map);
      map.on('click', e => this.point.set({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) }));
      this.map = map;
      this.ready.set(true);
      this.syncMarker(p);
      destroyRef.onDestroy(() => map.remove());
    });
  }

  private syncMarker(p: GeoPoint | null): void {
    const L = this.leaflet;
    if (!L || !this.map) return;
    if (!p) { this.marker?.remove(); this.marker = null; return; }
    if (!this.marker) {
      const icon = L.divIcon({ className: 'mpp-marker', html: '<span></span>', iconSize: [28, 28], iconAnchor: [14, 28] });
      this.marker = L.marker([p.lat, p.lng], { icon, draggable: true, keyboard: false, title: 'Position du laboratoire' }).addTo(this.map);
      this.marker.on('dragend', () => {
        const ll = this.marker!.getLatLng();
        this.point.set({ lat: round(ll.lat), lng: round(ll.lng) });
      });
      this.map.setView([p.lat, p.lng], Math.max(this.map.getZoom(), 15));
    } else {
      this.marker.setLatLng([p.lat, p.lng]);
      if (!this.map.getBounds().contains([p.lat, p.lng])) this.map.panTo([p.lat, p.lng]);
    }
  }

  /** Saisie manuelle : le marqueur suit dès que les deux valeurs sont valides. */
  protected type(which: 'lat' | 'lng', raw: string): void {
    this[which].set(raw);
    const lat = this.lat().trim().replace(',', '.');
    const lng = this.lng().trim().replace(',', '.');
    if (!lat && !lng) { this.error.set(''); this.point.set(null); return; }
    const a = Number(lat);
    const b = Number(lng);
    if (!lat || !lng || !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 90 || Math.abs(b) > 180) {
      this.error.set('Latitude entre −90 et 90, longitude entre −180 et 180, au format décimal (ex. 36.8456).');
      return;
    }
    this.error.set('');
    this.point.set({ lat: round(a), lng: round(b) });
  }

  protected clear(): void {
    this.lat.set('');
    this.lng.set('');
    this.error.set('');
    this.point.set(null);
  }

  /** Erreur de saisie en cours (empêche l'enregistrement). */
  hasError(): boolean {
    return !!this.error();
  }
}
