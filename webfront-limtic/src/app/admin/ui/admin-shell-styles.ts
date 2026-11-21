import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/**
 * Primitives visuelles communes aux écrans du back-office (`.bo-btn`, `.bo-card`,
 * `.bo-field`, `.bo-pill`…) et cellules de data-table (`.dt-*`). Chargées une fois par `AdminLayout` ; toutes les classes
 * sont préfixées `bo-` ou `dt-` pour ne jamais toucher le site public.
 */
@Component({
  selector: 'app-admin-shell-styles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: '',
  styleUrls: ['./ui-buttons.css', './ui-surfaces.css', './ui-forms.css', './ui-feedback.css', './ui-cells.css', './ui-prefixed.css'],
  host: { hidden: '' },
})
export class AdminShellStyles {}
