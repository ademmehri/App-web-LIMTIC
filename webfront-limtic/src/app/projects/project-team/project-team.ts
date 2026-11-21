import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ResearchProject } from '../../models/project.model';
import { ResearcherSummary } from '../../models/researcher.model';
import { ResearcherCard } from '../../researchers/researcher-card/researcher-card';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { fullName, memberLink, team } from '../project-utils';

/**
 * Onglet « Équipe » : cartes compactes des chercheurs du LIMTIC (celles de l'annuaire),
 * doctorants, puis participants externes. Pas d'e-mail sur la page publique.
 */
@Component({
  selector: 'app-project-team',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ResearcherCard, ResearcherAvatar],
  template: `
    <section aria-labelledby="team-internal">
      <h3 class="title" id="team-internal">Membres du LIMTIC</h3>
      <ul class="grid">
        @for (m of internal(); track m.key) {
          <li>
            @if (m.summary) {
              <app-researcher-card [researcher]="m.summary" variant="compact" [headingLevel]="3" [badge]="m.member.role" />
            } @else {
              <div class="person">
                <app-researcher-avatar [prenom]="m.member.prenom" [nom]="m.member.nom" [photoUrl]="m.member.photoUrl" [size]="48" tone="soft" />
                <div class="person__body">
                  @if (link(m.member); as l) { <a class="person__name" [routerLink]="l">{{ name(m.member) }}</a> }
                  @else { <span class="person__name">{{ name(m.member) }}</span> }
                  <span class="person__meta">{{ m.member.type === 'DOCTORANT' ? 'Doctorant' : 'Chercheur' }}</span>
                  @if (m.member.role) { <span class="person__role">{{ m.member.role }}</span> }
                </div>
              </div>
            }
          </li>
        }
      </ul>
    </section>

    @if (project().participantsExternes.length) {
      <section class="external" aria-labelledby="team-external">
        <h3 class="title" id="team-external">Participants externes</h3>
        <ul class="grid">
          @for (x of project().participantsExternes; track $index) {
            <li class="person">
              <app-researcher-avatar [prenom]="first(x.nom)" [nom]="rest(x.nom)" [size]="48" tone="muted" />
              <div class="person__body">
                <span class="person__name">{{ x.nom }}</span>
                @if (x.etablissement) { <span class="person__meta">{{ x.etablissement }}</span> }
                @if (x.role) { <span class="person__role">{{ x.role }}</span> }
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styleUrl: './project-team.css',
})
export class ProjectTeam {
  readonly project = input.required<ResearchProject>();
  readonly researchers = input<ResearcherSummary[]>([]);

  protected readonly name = fullName;
  protected readonly link = memberLink;

  protected readonly internal = computed(() => {
    const bySlug = new Map(this.researchers().map(r => [r.slug, r]));
    return team(this.project()).map(m => ({
      key: m.slug ?? fullName(m),
      member: m,
      summary: m.type === 'CHERCHEUR' && m.slug ? bySlug.get(m.slug) ?? null : null,
    }));
  });

  protected first(nom: string): string {
    return nom.split(' ')[0] ?? nom;
  }

  protected rest(nom: string): string {
    return nom.split(' ').slice(1).join(' ');
  }
}
