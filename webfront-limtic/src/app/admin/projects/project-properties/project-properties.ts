import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { ResearchProject } from '../../../models/project.model';
import { STATUS_LABEL, TYPE_LABEL, dateRange, deliverables, fullName, plainText, statusOf, team } from '../../../projects/project-utils';
import { Icon } from '../../../shared/icon/icon';
import { Avatar } from '../../ui/avatar/avatar';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { STATUS_TONE } from '../project-admin-labels';

const MAX_SEGMENTS = 24;

/** Liste de propriétés d'un projet : libellé avec icône à gauche, valeur à droite. */
@Component({
  selector: 'app-project-properties',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, StatusPill],
  template: `
    @let p = project();
    <dl class="props">
      <div class="prop">
        <dt><app-icon name="target" [size]="16" /> Statut</dt>
        <dd><app-status-pill [status]="status()" [label]="statusLabel[status()]" [tone]="tone[status()]" />
          @if (p.visibilite === 'INTERNE') { <span class="muted-pill">Interne</span> }
          @if (p.featured) { <span class="muted-pill muted-pill--green">Mis en avant sur l’accueil</span> }</dd>
      </div>
      <div class="prop">
        <dt><app-icon name="file" [size]="16" /> Description</dt>
        <dd>
          <p class="desc" [class.is-open]="open()" id="prop-desc">{{ summary() || '—' }}</p>
          @if (summary().length > 180) {
            <button type="button" class="more" [attr.aria-expanded]="open()" aria-controls="prop-desc" (click)="open.set(!open())">{{ open() ? 'Voir moins' : 'Voir plus' }}</button>
          }
        </dd>
      </div>
      <div class="prop">
        <dt><app-icon name="users" [size]="16" /> Équipe</dt>
        <dd>
          @if (people().length) {
            <ul class="people">
              @for (m of people(); track $index; let first = $first) {
                <li class="person"><app-avatar [name]="fullName(m)" [photo]="m.photoUrl" [size]="24" />{{ fullName(m) }}
                  @if (first && p.coordinateur) { <span class="person__role">coordination</span> }</li>
              }
            </ul>
          } @else { <span class="muted">Aucun membre renseigné</span> }
        </dd>
      </div>
      <div class="prop">
        <dt><app-icon name="calendar" [size]="16" /> Période</dt>
        <dd>{{ period() }}</dd>
      </div>
      <div class="prop">
        <dt><app-icon name="award" [size]="16" /> Programme</dt>
        <dd>
          @if (p.programme) { {{ p.programme }} } @else { <span class="muted">Non renseigné</span> }
          @if (p.referenceConvention) { <span class="muted"> · convention {{ p.referenceConvention }}</span> }
          @if (p.type) { <span class="muted"> · {{ typeLabel[p.type] }}</span> }
        </dd>
      </div>
      <div class="prop">
        <dt><app-icon name="flag" [size]="16" /> Jalons</dt>
        <dd>
          @if (milestones().total) {
            <span class="milestones" role="img" [attr.aria-label]="milestones().done + ' livrables terminés sur ' + milestones().total">
              @for (s of segments(); track $index) { <span class="seg" [class.is-done]="s"></span> }
            </span>
            <span class="milestones__label"><strong>{{ milestones().done }}</strong> / {{ milestones().total }} terminés</span>
          } @else { <span class="muted">Aucun livrable : ajoutez-en dans les lots de travail.</span> }
        </dd>
      </div>
    </dl>
  `,
  styleUrl: './project-properties.css',
})
export class ProjectProperties {
  readonly project = input.required<ResearchProject>();
  readonly now = input.required<Date>();

  protected readonly statusLabel = STATUS_LABEL;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly tone = STATUS_TONE;
  protected readonly fullName = fullName;
  protected readonly open = signal(false);

  protected readonly status = computed(() => statusOf(this.project(), this.now()));
  protected readonly summary = computed(() => plainText(this.project().description));
  protected readonly people = computed(() => team(this.project()));
  protected readonly period = computed(() => dateRange(this.project()));
  protected readonly milestones = computed(() => {
    const all = deliverables(this.project());
    return { total: all.length, done: all.filter(d => d.statut === 'TERMINE').length };
  });
  /** Une case par livrable (regroupées au-delà de 24 pour garder une barre lisible). */
  protected readonly segments = computed(() => {
    const { total, done } = this.milestones();
    const n = Math.min(total, MAX_SEGMENTS);
    return Array.from({ length: n }, (_, i) => i < Math.round((done / total) * n));
  });
}
