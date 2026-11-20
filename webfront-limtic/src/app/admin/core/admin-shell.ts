import { InjectionToken } from '@angular/core';

/**
 * Fourni par `AdminLayout` : les écrans repris du site (axes, paramètres, direction)
 * masquent leur navbar publique et leur lien « Retour » quand ils sont affichés
 * dans l'espace d'administration.
 */
export const ADMIN_SHELL = new InjectionToken<boolean>('ADMIN_SHELL');

/** Données de route lues par la barre du haut. */
export interface AdminRouteData {
  title: string;
  section?: string;
}
