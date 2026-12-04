import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearchProject } from '../../models/project.model';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { sanitizeRichText } from '../../director/rich-text';
import { WorkPackagesPanel } from '../work-packages-panel/work-packages-panel';
import { ProjectTeamTable } from '../project-team-table/project-team-table';
import { TYPE_LABEL, dateRange, fullName, memberLink, monthYear, team } from '../project-utils';

const MAX_FACES = 5;

/** Onglet « Vue d'ensemble » : présentation, équipe, avancement des lots et fiche « En bref ». */
@Component({
  selector: 'app-project-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar, WorkPackagesPanel, ProjectTeamTable],
  templateUrl: './project-overview.html',
  styleUrls: ['./project-overview.css', './project-overview-side.css'],
})
export class ProjectOverview {
  readonly project = input.required<ResearchProject>();
  readonly now = input.required<Date>();

  protected readonly typeLabel = TYPE_LABEL;
  protected readonly fullName = fullName;
  protected readonly memberLink = memberLink;
  protected readonly dateRange = dateRange;
  private static readonly TND = new Intl.NumberFormat('fr-TN', { maximumFractionDigits: 0 });
  /** Budget en dinars (« 120 000 TND »). */
  protected budget(value: number): string {
    return `${ProjectOverview.TND.format(value)} TND`;
  }

  /** Texte riche nettoyé ; un texte brut (ancien format) est découpé en paragraphes. */
  protected readonly html = computed(() => {
    const d = this.project().description.trim();
    if (!d) return '';
    if (/<[a-z][\s\S]*>/i.test(d)) return sanitizeRichText(d);
    return d.split(/\n{2,}/).map(par => `<p>${par.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`).join('');
  });
  protected readonly faces = computed(() => team(this.project()));
  protected readonly visibleFaces = computed(() => this.faces().slice(0, MAX_FACES));
  protected readonly moreFaces = computed(() => Math.max(0, this.faces().length - MAX_FACES));
  protected readonly facesLabel = computed(() => this.faces().map(fullName).join(', '));
  protected readonly period = computed(() => {
    const p = this.project();
    return p.dateFin ? `${monthYear(p.dateDebut)} – ${monthYear(p.dateFin)}` : `Depuis ${monthYear(p.dateDebut)}`;
  });
  protected readonly hasTeam = computed(() => this.faces().length > 0 || this.project().participantsExternes.length > 0);
}
