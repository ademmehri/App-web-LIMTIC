import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LabDirector } from '../../models/director.model';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { academicLinks } from '../../researchers/academic-links';
import { fullName } from '../../researchers/researcher-labels';
import { CONTACT_LINK } from '../../data/site-links';
import { sanitizeRichText } from '../rich-text';

@Component({
  selector: 'app-director-message',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar],
  templateUrl: './director-message.html',
  styleUrl: './director-message.css',
})
export class DirectorMessage {
  readonly director = input.required<LabDirector>();

  protected readonly contact = CONTACT_LINK;
  protected readonly r = computed(() => this.director().chercheur);
  protected readonly name = computed(() => fullName(this.r()));
  protected readonly html = computed(() => sanitizeRichText(this.director().motHtml));
  protected readonly links = computed(() => academicLinks(this.r().liens).filter(l => l.key !== 'email'));
  /**
   * Portrait détouré (PNG ou WebP, fond transparent), sinon photo encadrée, sinon initiales.
   * Un JPG n'a pas de transparence : il est affiché comme une photo encadrée.
   */
  protected readonly portrait = computed(() => {
    const d = this.director();
    if (d.portraitUrl) {
      const opaque = /\.jpe?g(\?|$)/i.test(d.portraitUrl);
      return { kind: opaque ? 'photo' as const : 'cutout' as const, src: d.portraitUrl };
    }
    if (d.chercheur.photoUrl) return { kind: 'photo' as const, src: d.chercheur.photoUrl };
    return { kind: 'initials' as const, src: null };
  });
}
