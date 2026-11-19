import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Pages chercheurs : rendues à la demande (données dynamiques, un profil par slug)
  { path: 'chercheurs', renderMode: RenderMode.Server },
  { path: 'laboratoire/directeur', renderMode: RenderMode.Server },
  { path: 'laboratoire/doctorants', renderMode: RenderMode.Server },
  { path: 'laboratoire/doctorants/:slug', renderMode: RenderMode.Server },
  { path: 'laboratoire/masteriens/:slug', renderMode: RenderMode.Server },
  // Espace d'administration : rendu côté navigateur uniquement (session locale)
  { path: 'admin/direction', renderMode: RenderMode.Client },
  { path: 'admin/doctorants', renderMode: RenderMode.Client },
  { path: 'admin/axes', renderMode: RenderMode.Client },
  { path: 'axes', renderMode: RenderMode.Server },
  { path: 'evenements', renderMode: RenderMode.Server },
  { path: 'evenements/:slug', renderMode: RenderMode.Server },
  { path: 'contact', renderMode: RenderMode.Server },
  { path: 'admin/evenements', renderMode: RenderMode.Client },
  { path: 'admin/messages', renderMode: RenderMode.Client },
  { path: 'admin/parametres', renderMode: RenderMode.Client },
  { path: 'axes/:slug', renderMode: RenderMode.Server },
  // Recherche pilotée par l'URL (?q=…) et fiches : rendues à la demande
  { path: 'publications', renderMode: RenderMode.Server },
  { path: 'publications/:id', renderMode: RenderMode.Server },
  { path: 'chercheurs/:slug', renderMode: RenderMode.Server },
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
