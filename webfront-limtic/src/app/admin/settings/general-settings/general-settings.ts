import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, signal } from '@angular/core';
import { Observable, concat, last, map, of } from 'rxjs';

import { DEFAULT_LOGO } from '../../../data/site-settings.defaults';
import { SettingsFile, SiteIdentity } from '../../../models/site-settings.model';
import { SiteSettingsService } from '../../../services/site-settings.service';
import { FileDraft, LogoUploader, draftChanged, draftOf } from '../logo-uploader/logo-uploader';
import { SettingsSection } from '../settings-section/settings-section';
import { SETTINGS_TAB, SettingsTab } from '../settings-tab';

export const PRESENTATION_MAX = 300;

/** Onglet « Général » : identité du laboratoire, logos (fond clair, fond sombre), favicon. */
@Component({
  selector: 'app-general-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSection, LogoUploader],
  templateUrl: './general-settings.html',
  styleUrl: './general-settings.css',
  providers: [{ provide: SETTINGS_TAB, useExisting: forwardRef(() => GeneralSettings) }],
})
export class GeneralSettings implements SettingsTab {
  private readonly site = inject(SiteSettingsService);

  protected readonly max = PRESENTATION_MAX;
  protected readonly defaultLogo = DEFAULT_LOGO;
  protected readonly identity = signal<SiteIdentity>({ ...this.site.identity() });
  protected readonly light = signal<FileDraft>(draftOf(this.site.settings().logos.clair));
  protected readonly dark = signal<FileDraft>(draftOf(this.site.settings().logos.sombre));
  protected readonly favicon = signal<FileDraft>(draftOf(this.site.settings().logos.favicon));

  protected readonly errors = computed(() => {
    const i = this.identity();
    const e: Partial<Record<keyof SiteIdentity, string>> = {};
    if (!i.nom.trim()) e.nom = 'Indiquez le nom complet du laboratoire.';
    if (!i.acronyme.trim()) e.acronyme = 'Indiquez l’acronyme : il apparaît dans l’onglet du navigateur et le pied de page.';
    else if (i.acronyme.length > 20) e.acronyme = 'L’acronyme ne doit pas dépasser 20 caractères.';
    if (i.presentation.length > PRESENTATION_MAX) e.presentation = `La présentation dépasse ${PRESENTATION_MAX} caractères.`;
    return e;
  });

  readonly valid = computed(() => Object.keys(this.errors()).length === 0);
  readonly dirty = computed(() =>
    JSON.stringify(this.identity()) !== JSON.stringify(this.site.identity())
    || [this.light(), this.dark(), this.favicon()].some(draftChanged));

  /** Aperçu : le logo tel qu'il sera affiché après enregistrement. */
  protected readonly previewLight = computed(() => this.light().url ?? DEFAULT_LOGO);
  protected readonly previewDark = computed(() => this.dark().url);

  protected set<K extends keyof SiteIdentity>(key: K, value: string): void {
    this.identity.update(i => ({ ...i, [key]: value }));
  }

  save(): Observable<void> {
    const files: [SettingsFile, FileDraft][] = [['logo-clair', this.light()], ['logo-sombre', this.dark()], ['favicon', this.favicon()]];
    const steps: Observable<unknown>[] = files.filter(([, d]) => draftChanged(d)).map(([type, d]) =>
      d.file ? this.site.upload(type, d.file) : this.site.removeFile(type));
    const i = this.identity();
    if (JSON.stringify(i) !== JSON.stringify(this.site.identity())) {
      steps.push(this.site.saveGroup('identite', { ...i, nom: i.nom.trim(), acronyme: i.acronyme.trim(), presentation: i.presentation.trim() }));
    }
    return concat(of(null), ...steps).pipe(last(), map(() => this.reset()));
  }

  reset(): void {
    const s = this.site.settings();
    this.identity.set({ ...s.identite });
    this.light.set(draftOf(s.logos.clair));
    this.dark.set(draftOf(s.logos.sombre));
    this.favicon.set(draftOf(s.logos.favicon));
  }
}
