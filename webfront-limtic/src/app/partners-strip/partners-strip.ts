import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { I18nService } from '../i18n/i18n.service';
import { PARTNERS, Partner } from '../data/partners';

@Component({
  selector: 'app-partners-strip',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './partners-strip.html',
  styleUrl: './partners-strip.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnersStrip {
  protected readonly i18n = inject(I18nService);

  /** Liste injectable (ex. depuis l'API admin plus tard) ; par défaut data/partners.ts */
  readonly partners = input<Partner[]>(PARTNERS);

  /** Logos dont le fichier n'a pas pu être chargé => pastille texte */
  private readonly brokenLogos = signal<ReadonlySet<string>>(new Set());

  /**
   * Nombre de copies de la liste : assez pour couvrir la largeur de l'écran
   * pendant toute la boucle, même avec peu de partenaires.
   */
  protected readonly clones = computed(() =>
    Array.from({ length: Math.max(1, Math.ceil(12 / Math.max(1, this.partners().length))) }, (_, i) => i),
  );

  /** Vitesse constante (≈ 5 s par logo) quelle que soit la longueur de la liste */
  protected readonly duration = computed(() => `${Math.max(20, this.partners().length * 5)}s`);

  protected hasLogo(p: Partner): boolean {
    return !!p.logo && !this.brokenLogos().has(p.name);
  }

  protected onLogoError(p: Partner): void {
    this.brokenLogos.update(set => new Set(set).add(p.name));
  }

  protected label(p: Partner): string {
    return p.context ? `${p.name} — ${p.country} (${p.context})` : `${p.name} — ${p.country}`;
  }
}
