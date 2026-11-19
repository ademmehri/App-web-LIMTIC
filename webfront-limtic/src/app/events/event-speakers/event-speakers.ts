import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { EventSpeaker } from '../../models/event.model';

/** Intervenants : les membres du LIMTIC renvoient vers leur page chercheur. */
@Component({
  selector: 'app-event-speakers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ResearcherAvatar],
  template: `
    <h2 class="title" id="speakers-title">Intervenants</h2>
    <ul class="list" aria-labelledby="speakers-title">
      @for (s of speakers(); track $index) {
        <li class="sp" [class.sp--link]="!!s.slug">
          <app-researcher-avatar tone="soft" [prenom]="s.prenom" [nom]="s.nom" [photoUrl]="s.photoUrl" [size]="52" />
          <div class="sp__text">
            @if (s.slug) {
              <a class="sp__name" [routerLink]="['/chercheurs', s.slug]">{{ s.prenom }} {{ s.nom }}</a>
            } @else {
              <span class="sp__name">{{ s.prenom }} {{ s.nom }}</span>
            }
            @if (meta(s); as m) { <span class="sp__meta">{{ m }}</span> }
            @if (s.intervention) { <span class="sp__talk">{{ s.intervention }}</span> }
          </div>
        </li>
      }
    </ul>
  `,
  styleUrl: './event-speakers.css',
})
export class EventSpeakers {
  readonly speakers = input.required<EventSpeaker[]>();

  /** « Professeure · Université partenaire » */
  protected meta(s: EventSpeaker): string {
    return [s.fonction, s.etablissement].filter(Boolean).join(' · ');
  }
}
