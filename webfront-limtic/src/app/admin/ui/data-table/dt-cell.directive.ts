import { Directive, TemplateRef, inject, input } from '@angular/core';

/**
 * Contexte d'une cellule. La ligne est typée `any` : Angular ne peut pas déduire
 * le type des lignes du tableau parent dans un `<ng-template>` projeté.
 */
export interface DtCellContext {
  $implicit: any;
}

/** Gabarit d'une cellule : `<ng-template dtCell="nom" let-row>…</ng-template>`. */
@Directive({ selector: 'ng-template[dtCell]' })
export class DtCell {
  readonly key = input.required<string>({ alias: 'dtCell' });
  readonly template = inject<TemplateRef<DtCellContext>>(TemplateRef);

  static ngTemplateContextGuard(_dir: DtCell, ctx: unknown): ctx is DtCellContext {
    return true;
  }
}
