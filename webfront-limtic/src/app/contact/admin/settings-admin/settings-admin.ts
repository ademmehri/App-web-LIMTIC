import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Navbar } from '../../../navbar/navbar';
import { Icon } from '../../../shared/icon/icon';
import { ContactService } from '../../../services/contact.service';
import { ContactSettings } from '../../../models/event.model';
import { ADMIN_SHELL } from '../../../admin/core/admin-shell';

type Network = keyof ContactSettings['reseaux'];
const NETWORKS: { key: Network; label: string }[] = [
  { key: 'linkedin', label: 'LinkedIn' }, { key: 'facebook', label: 'Facebook' }, { key: 'x', label: 'X' },
  { key: 'youtube', label: 'YouTube' }, { key: 'github', label: 'GitHub' },
];

/** Paramètres généraux : coordonnées affichées sur la page Contact et dans le site (/admin/parametres). */
@Component({
  selector: 'app-settings-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, Icon],
  templateUrl: './settings-admin.html',
  styleUrl: '../../../director/director-admin/director-admin.css',
})
export class SettingsAdmin {
  protected readonly inShell = inject(ADMIN_SHELL, { optional: true }) ?? false;
  private readonly service = inject(ContactService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly networks = NETWORKS;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly message = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);

  protected readonly email = signal('');
  protected readonly telephone = signal('');
  protected readonly adresse = signal('');
  protected readonly lat = signal('');
  protected readonly lng = signal('');
  protected readonly reseaux = signal<Record<Network, string>>({ linkedin: '', facebook: '', x: '', youtube: '', github: '' });

  protected readonly errors = computed(() => {
    const e: string[] = [];
    if (this.email() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.email())) e.push('L’adresse e-mail n’est pas valide.');
    const lat = this.lat(), lng = this.lng();
    if ((lat || lng) && !(this.isCoord(lat, 90) && this.isCoord(lng, 180))) {
      e.push('Coordonnées GPS : latitude entre -90 et 90, longitude entre -180 et 180 (point décimal), ou les deux vides.');
    }
    for (const n of NETWORKS) if (this.reseaux()[n.key] && !/^https:\/\//.test(this.reseaux()[n.key])) e.push(`${n.label} : l’adresse doit commencer par https://.`);
    return e;
  });

  constructor() {
    inject(Title).setTitle('Paramètres généraux — Administration LIMTIC');
    this.service.settings$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: s => {
        this.email.set(s.email ?? '');
        this.telephone.set(s.telephone ?? '');
        this.adresse.set(s.adresse ?? '');
        this.lat.set(s.coordonnees ? String(s.coordonnees.lat) : '');
        this.lng.set(s.coordonnees ? String(s.coordonnees.lng) : '');
        this.reseaux.set(Object.fromEntries(NETWORKS.map(n => [n.key, s.reseaux[n.key] ?? ''])) as Record<Network, string>);
        this.loading.set(false);
      },
      error: () => { this.loading.set(false); this.message.set({ kind: 'error', text: 'Les paramètres n’ont pas pu être chargés.' }); },
    });
  }

  private isCoord(v: string, max: number): boolean {
    const n = Number(v);
    return v.trim() !== '' && Number.isFinite(n) && Math.abs(n) <= max;
  }

  protected value(e: Event): string {
    return (e.target as HTMLInputElement).value.trim();
  }

  protected setNetwork(key: Network, v: string): void {
    this.reseaux.update(r => ({ ...r, [key]: v }));
  }

  protected save(): void {
    if (this.saving() || this.errors().length) return;
    this.saving.set(true);
    const r = this.reseaux();
    this.service.saveSettings({
      email: this.email() || null,
      telephone: this.telephone() || null,
      adresse: this.adresse() || null,
      coordonnees: this.lat() && this.lng() ? { lat: Number(this.lat()), lng: Number(this.lng()) } : null,
      reseaux: Object.fromEntries(NETWORKS.map(n => [n.key, r[n.key] || null])),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.message.set({ kind: 'ok', text: 'Paramètres enregistrés.' }); },
      error: () => { this.saving.set(false); this.message.set({ kind: 'error', text: 'L’enregistrement a échoué.' }); },
    });
  }
}
