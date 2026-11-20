import { Router } from '@angular/router';

import { ImportType } from '../../models/import.model';

/** Ouvre l'assistant d'import avec le type déjà choisi ; « Retour » ramène au tableau d'origine. */
export function openImport(router: Router, type: ImportType, retour: string): void {
  router.navigate(['/admin/import'], { queryParams: { type, retour } });
}

/** Import qui a créé une fiche (`importId` renvoyé par le back) : filtre `?import=` des tableaux. */
export const importLot = (row: object): number | null => (row as { importId?: number | null }).importId ?? null;
