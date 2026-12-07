import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearcherSummary } from '../../models/researcher.model';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../researcher-avatar/researcher-avatar';
import { academicLinks } from '../academic-links';
import { STATUS_LABELS, fullName, gradeLabel, honorific } from '../researcher-labels';

@Component({
  selector: 'app-researcher-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar],
  templateUrl: './researcher-card.html',
  styleUrls: ['./researcher-card.css', './researcher-card-compact.css'],
})
export class ResearcherCard {
  readonly researcher = input.required<ResearcherSummary>();
  /** Niveau du titre selon la page hôte. */
  readonly headingLevel = input<2 | 3>(2);
  /** « compact » : avatar, nom, grade et établissement (listes de membres). */
  readonly variant = input<'full' | 'compact'>('full');
  /** Pastille facultative de la version compacte (« Responsable de l'axe »). */
  readonly badge = input<string | null>(null);

  protected readonly name = computed(() => fullName(this.researcher()));
  protected readonly title = computed(() => {
    const h = honorific(this.researcher().grade);
    return h ? `${h} ${this.name()}` : this.name();
  });
  protected readonly grade = computed(() => gradeLabel(this.researcher().grade));
  protected readonly position = computed(() => {
    const r = this.researcher();
    return r.statut === 'ACTIF' ? this.grade() : STATUS_LABELS[r.statut];
  });
  /** Ligne de la version compacte : seulement les informations renseignées. */
  protected readonly compactMeta = computed(() =>
    [this.position(), this.researcher().etablissement].filter(Boolean).join(' · '));
  protected readonly mainAxis = computed(() => this.researcher().axes[0] ?? null);
  protected readonly otherAxes = computed(() => Math.max(0, this.researcher().axes.length - 1));
  protected readonly links = computed(() => academicLinks(this.researcher().liens));
  protected readonly photoAlt = computed(() =>
    this.researcher().photoUrl ? `Portrait de ${this.name()}` : '');
}
