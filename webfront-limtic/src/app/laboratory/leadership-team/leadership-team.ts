import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AxisSummary } from '../../models/axis.model';
import { LabDirector } from '../../models/director.model';
import { ResearcherSummary } from '../../models/researcher.model';
import { AcademicLinkView, academicLinks } from '../../researchers/academic-links';
import { initials } from '../../researchers/researcher-labels';
import { Icon } from '../../shared/icon/icon';

interface Leader {
  slug: string;
  prenom: string;
  nom: string;
  photoUrl: string | null;
  role: string;
  links: AcademicLinkView[];
}

/**
 * Équipe de direction : le directeur puis les responsables d'axes (données des axes et de la direction).
 * Photo réelle ou initiales ; au survol ou au focus, les liens académiques apparaissent sur le bord de la photo.
 */
@Component({
  selector: 'app-leadership-team',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './leadership-team.html',
  styleUrl: './leadership-team.css',
})
export class LeadershipTeam {
  readonly director = input<LabDirector | null>(null);
  readonly axes = input<AxisSummary[]>([]);
  readonly researchers = input<ResearcherSummary[]>([]);

  protected readonly initials = initials;

  protected readonly leaders = computed<Leader[]>(() => {
    const bySlug = new Map(this.researchers().map(r => [r.slug, r]));
    const out: Leader[] = [];
    const linksOf = (slug: string) => {
      const r = bySlug.get(slug);
      return r ? academicLinks(r.liens, ['googleScholar', 'orcid', 'linkedin', 'email']) : [];
    };
    const d = this.director();
    if (d) {
      const c = d.chercheur;
      out.push({ slug: c.slug, prenom: c.prenom, nom: c.nom, photoUrl: d.portraitUrl ?? c.photoUrl, role: d.fonction, links: linksOf(c.slug) });
    }
    const roles = new Map<string, { lead: AxisSummary['responsables'][number]; axes: string[] }>();
    for (const a of this.axes()) {
      for (const lead of a.responsables) {
        const entry = roles.get(lead.slug) ?? { lead, axes: [] };
        entry.axes.push(a.nom);
        roles.set(lead.slug, entry);
      }
    }
    for (const { lead, axes } of roles.values()) {
      const existing = out.find(l => l.slug === lead.slug);
      const role = axes.length > 1 ? `Responsable des axes ${axes.join(' et ')}` : `Responsable de l’axe ${axes[0]}`;
      if (existing) existing.role = `${existing.role} · ${role}`;
      else out.push({ slug: lead.slug, prenom: lead.prenom, nom: lead.nom, photoUrl: lead.photoUrl, role, links: linksOf(lead.slug) });
    }
    return out;
  });
}
