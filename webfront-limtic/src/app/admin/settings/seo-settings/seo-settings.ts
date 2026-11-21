import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, signal } from '@angular/core';
import { Observable, concat, defer, last, map, of } from 'rxjs';

import { SiteSeo } from '../../../models/site-settings.model';
import { SiteSettingsService } from '../../../services/site-settings.service';
import { FileDraft, LogoUploader, draftChanged, draftOf } from '../logo-uploader/logo-uploader';
import { SeoPreview } from '../seo-preview/seo-preview';
import { SettingsSection } from '../settings-section/settings-section';
import { SETTINGS_TAB, SettingsTab } from '../settings-tab';

export const TITLE_MAX = 60;
export const DESC_MAX = 160;

/**
 * Onglet « Référencement » : titre, description, mots-clés et image de partage, utilisés
 * par le rendu serveur (`<title>`, `meta description`, Open Graph) des pages sans titre propre.
 */
@Component({
  selector: 'app-seo-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSection, LogoUploader, SeoPreview],
  templateUrl: './seo-settings.html',
  styleUrl: './seo-settings.css',
  providers: [{ provide: SETTINGS_TAB, useExisting: forwardRef(() => SeoSettings) }],
})
export class SeoSettings implements SettingsTab {
  protected readonly site = inject(SiteSettingsService);

  protected readonly titleMax = TITLE_MAX;
  protected readonly descMax = DESC_MAX;
  protected readonly titre = signal(this.site.settings().seo.titre);
  protected readonly description = signal(this.site.settings().seo.description);
  protected readonly keywords = signal(this.site.settings().seo.motsCles.join(', '));
  protected readonly image = signal<FileDraft>(draftOf(this.site.settings().seo.image));

  private readonly value = computed<SiteSeo>(() => ({
    titre: this.titre().trim(),
    description: this.description().trim(),
    motsCles: this.keywords().split(',').map(k => k.trim()).filter(Boolean),
    image: this.site.settings().seo.image,
  }));

  protected readonly errors = computed(() => {
    const e: { titre?: string; description?: string } = {};
    if (!this.titre().trim()) e.titre = 'Indiquez un titre : il s’affiche dans l’onglet du navigateur et dans Google.';
    else if (this.titre().length > TITLE_MAX) e.titre = `Au-delà de ${TITLE_MAX} caractères, Google coupe le titre.`;
    if (this.description().length > DESC_MAX) e.description = `Au-delà de ${DESC_MAX} caractères, Google coupe la description.`;
    return e;
  });

  readonly valid = computed(() => Object.keys(this.errors()).length === 0);
  readonly dirty = computed(() =>
    JSON.stringify(this.value()) !== JSON.stringify(this.site.settings().seo) || draftChanged(this.image()));

  save(): Observable<void> {
    const steps: Observable<unknown>[] = [];
    const img = this.image();
    if (draftChanged(img)) steps.push(img.file ? this.site.upload('partage', img.file) : this.site.removeFile('partage'));
    const saved = this.site.settings().seo;
    const { image: _image, ...rest } = this.value();
    const { image: _saved, ...before } = saved;
    if (JSON.stringify(rest) !== JSON.stringify(before)) {
      steps.push(defer(() => this.site.saveGroup('seo', { ...rest, image: this.site.settings().seo.image })));
    }
    return concat(of(null), ...steps).pipe(last(), map(() => this.reset()));
  }

  reset(): void {
    const s = this.site.settings().seo;
    this.titre.set(s.titre);
    this.description.set(s.description);
    this.keywords.set(s.motsCles.join(', '));
    this.image.set(draftOf(s.image));
  }
}
