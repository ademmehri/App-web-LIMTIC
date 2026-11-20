import { Directive, TemplateRef, inject } from '@angular/core';

import { DtCellContext } from './dt-cell.directive';

/** Détail dépliable d'une ligne : `<ng-template dtDetail let-row>…</ng-template>`. */
@Directive({ selector: 'ng-template[dtDetail]' })
export class DtDetail {
  readonly template = inject<TemplateRef<DtCellContext>>(TemplateRef);

  static ngTemplateContextGuard(_dir: DtDetail, ctx: unknown): ctx is DtCellContext {
    return true;
  }
}
