import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Pages chercheurs : rendues à la demande (données dynamiques, un profil par slug)
  { path: 'chercheurs', renderMode: RenderMode.Server },
  { path: 'laboratoire', renderMode: RenderMode.Server },
  { path: 'confidentialite', renderMode: RenderMode.Server },
  { path: 'mentions-legales', renderMode: RenderMode.Server },
  { path: 'credits', renderMode: RenderMode.Server },
  // Recherche documentaire publique (partie 3)
  { path: 'documents', renderMode: RenderMode.Server },
  { path: 'documents/:id', renderMode: RenderMode.Server },
  { path: 'thematiques', renderMode: RenderMode.Server },
  { path: 'laboratoire/directeur', renderMode: RenderMode.Server },
  { path: 'laboratoire/doctorants', renderMode: RenderMode.Server },
  { path: 'laboratoire/doctorants/:slug', renderMode: RenderMode.Server },
  { path: 'laboratoire/masteriens/:slug', renderMode: RenderMode.Server },
  { path: 'axes', renderMode: RenderMode.Server },
  { path: 'evenements', renderMode: RenderMode.Server },
  { path: 'evenements/:slug', renderMode: RenderMode.Server },
  { path: 'projets', renderMode: RenderMode.Server },
  { path: 'projets/:slug', renderMode: RenderMode.Server },
  { path: 'projects', renderMode: RenderMode.Server },
  { path: 'actualites', renderMode: RenderMode.Server },
  { path: 'actualites/:slug', renderMode: RenderMode.Server },
  { path: 'contact', renderMode: RenderMode.Server },
  { path: 'axes/:slug', renderMode: RenderMode.Server },
  // Recherche pilotée par l'URL (?q=…) et fiches : rendues à la demande
  { path: 'publications', renderMode: RenderMode.Server },
  { path: 'publications/:id', renderMode: RenderMode.Server },
  { path: 'chercheurs/:slug', renderMode: RenderMode.Server },
  // Connexion : rendue à la demande pour respecter ?mode=inscription dès le premier affichage
  { path: 'auth', renderMode: RenderMode.Server },
  // Espace d'administration : rendu côté navigateur uniquement (session locale)
  { path: 'changer-mot-de-passe', renderMode: RenderMode.Client },
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'admin-dashboard', renderMode: RenderMode.Client },
  { path: 'dashboardRechercheur', renderMode: RenderMode.Client },
  // Pages statiques : prérendues au build
  { path: 'home', renderMode: RenderMode.Prerender },
  // Toute autre adresse : page introuvable, rendue à la demande (statut 404 posé par NotFoundPage)
  { path: '**', renderMode: RenderMode.Server },
];
