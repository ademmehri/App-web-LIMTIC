import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, signal, viewChild } from '@angular/core';
import { Observable, map } from 'rxjs';

import { GeoPoint } from '../../../models/event.model';
import { SiteContact } from '../../../models/site-settings.model';
import { SiteSettingsService } from '../../../services/site-settings.service';
import { Icon } from '../../../shared/icon/icon';
import { MapPositionPicker } from '../map-position-picker/map-position-picker';
import { SettingsSection } from '../settings-section/settings-section';
import { EMAIL, PHONE, SETTINGS_TAB, SettingsTab } from '../settings-tab';

export const DIAL_CODES = ['+216', '+213', '+212', '+33', '+32', '+41', '+49', '+39', '+34', '+1'];

/** « +216 71 000 000 » → [« +216 », « 71 000 000 »] ; sans indicatif : +216 par défaut. */
export function splitPhone(v: string | null): [string, string] {
  const m = /^(\+\d{1,3})\s*(.*)$/.exec(v ?? '');
  return m && DIAL_CODES.includes(m[1]) ? [m[1], m[2]] : ['+216', v ?? ''];
}

type Field = keyof Omit<SiteContact, 'coordonnees'>;

/** Onglet « Coordonnées » : contact, adresse et position sur la carte (PUT /api/admin/parametres/contact). */
@Component({
  selector: 'app-contact-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSection, MapPositionPicker, Icon],
  templateUrl: './contact-settings.html',
  styleUrl: './contact-settings.css',
  providers: [{ provide: SETTINGS_TAB, useExisting: forwardRef(() => ContactSettingsTab) }],
})
export class ContactSettingsTab implements SettingsTab {
  private readonly site = inject(SiteSettingsService);
  private readonly picker = viewChild(MapPositionPicker);

  protected readonly dialCodes = DIAL_CODES;
  protected readonly draft = signal<SiteContact>({ ...this.site.contact() });
  protected readonly phone = signal<[string, string]>(splitPhone(this.site.contact().telephone));
  protected readonly fax = signal<[string, string]>(splitPhone(this.site.contact().fax));

  protected readonly errors = computed(() => {
    const d = this.draft();
    const e: Partial<Record<Field, string>> = {};
    if (d.email && !EMAIL.test(d.email)) e.email = 'Adresse e-mail invalide : vérifiez le « @ » et le nom de domaine.';
    if (d.telephone && !PHONE.test(d.telephone)) e.telephone = 'Numéro invalide : chiffres et espaces uniquement (ex. 71 000 000).';
    if (d.fax && !PHONE.test(d.fax)) e.fax = 'Numéro invalide : chiffres et espaces uniquement.';
    if (d.codePostal && !/^[\dA-Z -]{3,10}$/i.test(d.codePostal)) e.codePostal = 'Code postal invalide.';
    return e;
  });

  readonly valid = computed(() => Object.keys(this.errors()).length === 0 && !this.picker()?.hasError());
  readonly dirty = computed(() => JSON.stringify(this.normalized()) !== JSON.stringify(this.site.contact()));

  /** Valeurs telles qu'elles seront enregistrées : champs vides à `null`. */
  private readonly normalized = computed<SiteContact>(() => {
    const d = this.draft();
    const clean = (v: string | null) => (v && v.trim() ? v.trim() : null);
    return {
      email: clean(d.email), telephone: clean(d.telephone), fax: clean(d.fax), adresse: clean(d.adresse),
      codePostal: clean(d.codePostal), ville: clean(d.ville), pays: clean(d.pays), horaires: clean(d.horaires),
      coordonnees: d.coordonnees,
    };
  });

  protected set(field: Field, value: string): void {
    this.draft.update(d => ({ ...d, [field]: value }));
  }

  protected setPhone(field: 'telephone' | 'fax', part: 0 | 1, value: string): void {
    const sig = field === 'telephone' ? this.phone : this.fax;
    sig.update(p => (part === 0 ? [value, p[1]] : [p[0], value]));
    const [code, number] = sig();
    this.set(field, number.trim() ? `${code} ${number.trim()}` : '');
  }

  protected setPoint(p: GeoPoint | null): void {
    this.draft.update(d => ({ ...d, coordonnees: p }));
  }

  save(): Observable<void> {
    return this.site.saveContact(this.normalized(), this.site.settings().reseaux).pipe(map(() => this.reset()));
  }

  reset(): void {
    const c = this.site.contact();
    this.draft.set({ ...c });
    this.phone.set(splitPhone(c.telephone));
    this.fax.set(splitPhone(c.fax));
  }
}
