import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { ProjectPartner } from '../../models/project.model';
import { Icon } from '../../shared/icon/icon';

/** Partenaires du consortium : logo fourni par l'équipe (ou initiales), établissement, pays et rôle. */
@Component({
  selector: 'app-project-partners',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <p class="summary">
      <app-icon name="globe" [size]="18" />
      {{ partners().length }} établissement{{ partners().length > 1 ? 's' : '' }} · {{ countries().length }} pays :
      {{ countries().join(', ') }}
    </p>
    <ul class="grid">
      @for (p of partners(); track p.etablissement) {
        <li class="partner">
          <span class="partner__logo">
            @if (p.logoUrl && !failed().has(p.logoUrl)) {
              <img [src]="p.logoUrl" [alt]="'Logo : ' + p.etablissement" loading="lazy" (error)="hide(p.logoUrl)" />
            } @else {
              <span class="partner__initials" aria-hidden="true">{{ initials(p.etablissement) }}</span>
            }
          </span>
          <span class="partner__body">
            <span class="partner__name">{{ p.etablissement }}</span>
            <span class="partner__country">{{ p.pays }}</span>
          </span>
          @if (p.role === 'COORDINATEUR') { <span class="partner__role">Coordinateur du consortium</span> }
        </li>
      }
    </ul>
  `,
  styleUrl: './project-partners.css',
})
export class ProjectPartners {
  readonly partners = input.required<ProjectPartner[]>();

  private readonly failedSet = signal<ReadonlySet<string>>(new Set());
  protected readonly failed = this.failedSet.asReadonly();
  protected readonly countries = computed(() => [...new Set(this.partners().map(p => p.pays))]);

  protected hide(url: string): void {
    this.failedSet.update(s => new Set([...s, url]));
  }

  /** « Università di Bologna » → « UB » (mots de plus de 3 lettres). */
  protected initials(name: string): string {
    const words = name.replace(/[(),]/g, ' ').split(/\s+/).filter(w => w.length > 3 || /^[A-Z]{2,}$/.test(w));
    return (words.slice(0, 2).map(w => w[0]).join('') || name.slice(0, 2)).toUpperCase();
  }
}
