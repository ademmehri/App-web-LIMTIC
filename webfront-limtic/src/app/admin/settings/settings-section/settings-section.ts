import { ChangeDetectionStrategy, Component, input } from '@angular/core';

let seq = 0;

/** Section de formulaire : titre et aide à gauche (≈ 280 px), champs à droite, fine ligne entre deux sections. */
@Component({
  selector: 'app-settings-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="intro">
      <h3 [id]="id">{{ heading() }}</h3>
      @if (help()) { <p>{{ help() }}</p> }
      <ng-content select="[section-aside]" />
    </div>
    <div class="fields" role="group" [attr.aria-labelledby]="id">
      <ng-content />
    </div>
  `,
  styleUrl: './settings-section.css',
})
export class SettingsSection {
  protected readonly id = `ss-${++seq}`;
  readonly heading = input.required<string>();
  readonly help = input('');
}
