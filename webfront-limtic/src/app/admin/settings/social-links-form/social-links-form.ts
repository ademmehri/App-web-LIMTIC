import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';

import { NETWORKS } from '../../../data/site-settings.defaults';
import { NetworkKey, SiteNetwork } from '../../../models/site-settings.model';
import { SiteSettingsService } from '../../../services/site-settings.service';
import { SettingsSection } from '../settings-section/settings-section';
import { SETTINGS_TAB, SettingsTab } from '../settings-tab';

interface Row {
  /** Identifiant après le préfixe, ou adresse complète si elle ne suit pas le préfixe. */
  value: string;
  visible: boolean;
}

const isFull = (v: string) => /^[a-z]+:\/\//i.test(v.trim());

function toRows(r: Record<NetworkKey, SiteNetwork>): Record<NetworkKey, Row> {
  return Object.fromEntries(NETWORKS.map(n => {
    const url = r[n.key].url ?? '';
    return [n.key, { value: url.startsWith(n.prefix) ? url.slice(n.prefix.length) : url, visible: r[n.key].visible }];
  })) as Record<NetworkKey, Row>;
}

/** Onglet « Réseaux sociaux » : une ligne par réseau, préfixe d'URL fixe, interrupteur d'affichage. */
@Component({
  selector: 'app-social-links-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSection],
  templateUrl: './social-links-form.html',
  styleUrl: './social-links-form.css',
  providers: [{ provide: SETTINGS_TAB, useExisting: forwardRef(() => SocialLinksForm) }],
})
export class SocialLinksForm implements SettingsTab {
  private readonly site = inject(SiteSettingsService);

  protected readonly networks = NETWORKS;
  protected readonly rows = signal(toRows(this.site.settings().reseaux));

  /** Réseaux tels qu'ils seront enregistrés. */
  private readonly result = computed(() => Object.fromEntries(NETWORKS.map(n => {
    const row = this.rows()[n.key];
    const v = row.value.trim();
    return [n.key, { url: !v ? null : isFull(v) ? v : n.prefix + v, visible: row.visible }];
  })) as Record<NetworkKey, SiteNetwork>);

  protected readonly errors = computed(() => {
    const e: Partial<Record<NetworkKey, string>> = {};
    for (const n of NETWORKS) {
      const v = this.rows()[n.key].value.trim();
      if (!v) continue;
      if (isFull(v)) {
        if (!/^https:\/\/[^\s/$.?#][^\s]*$/i.test(v)) e[n.key] = 'Adresse invalide : elle doit commencer par https:// et ne contenir aucun espace.';
      } else if (/\s/.test(v)) {
        e[n.key] = 'L’identifiant ne doit pas contenir d’espace : collez la fin de l’adresse de la page.';
      } else if (!/^[\w.@%=&?/~+-]+$/.test(v)) {
        e[n.key] = 'Caractères non autorisés : collez l’adresse complète de la page si besoin.';
      }
    }
    return e;
  });

  readonly valid = computed(() => Object.keys(this.errors()).length === 0);
  readonly dirty = computed(() => JSON.stringify(this.result()) !== JSON.stringify(this.site.settings().reseaux));

  protected full(key: NetworkKey): boolean {
    return isFull(this.rows()[key].value);
  }

  protected set(key: NetworkKey, change: Partial<Row>): void {
    this.rows.update(r => ({ ...r, [key]: { ...r[key], ...change } }));
  }

  /** Une adresse collée en entier perd son préfixe quand il correspond. */
  protected paste(key: NetworkKey, prefix: string, value: string): void {
    const v = value.trim();
    this.set(key, { value: v.startsWith(prefix) ? v.slice(prefix.length) : value });
  }

  save(): Observable<void> {
    return this.site.saveContact(this.site.contact(), this.result()).pipe(map(() => this.reset()));
  }

  reset(): void {
    this.rows.set(toRows(this.site.settings().reseaux));
  }
}
