import { Router, Routes } from '@angular/router';
import { inject } from '@angular/core';

import { Homepage } from './homepage/homepage';
import { authGuard, guestGuard, passwordChangeGuard } from './guards/auth.guard';
import { Publications } from './publications/publications';

export const routes: Routes = [
  { path: '',                     redirectTo: 'home', pathMatch: 'full' },
  { path: 'home',                 component: Homepage },
  { path: 'auth', canActivate: [guestGuard],
    loadComponent: () => import('./auth/auth-page/auth-page').then(m => m.AuthPage) },
  { path: 'changer-mot-de-passe', canActivate: [passwordChangeGuard],
    loadComponent: () => import('./auth/password-change-page/password-change-page').then(m => m.PasswordChangePage) },
  { path: 'publications',         component: Publications },
  // Ancienne adresse : /projects?projet={id} → /projets/{id}, /projects → /projets (filtres conservés)
  { path: 'projects', redirectTo: ({ queryParams }) => {
      const { projet, ...rest } = queryParams;
      return inject(Router).createUrlTree(projet ? ['/projets', projet] : ['/projets'], { queryParams: projet ? {} : rest });
    } },
  { path: 'projets',
    loadComponent: () => import('./projects/projects-page/projects-page').then(m => m.ProjectsPage) },
  { path: 'projets/:slug',
    loadComponent: () => import('./projects/project-page/project-page').then(m => m.ProjectPage) },
  { path: 'publications/:id',
    loadComponent: () => import('./publications/publication-detail/publication-detail').then(m => m.PublicationDetail) },
  { path: 'laboratoire',
    loadComponent: () => import('./laboratory/lab-page/lab-page').then(m => m.LabPage) },
  { path: 'confidentialite', data: { legal: 'confidentialite' },
    loadComponent: () => import('./legal/legal-page/legal-page').then(m => m.LegalPage) },
  { path: 'mentions-legales', data: { legal: 'mentions-legales' },
    loadComponent: () => import('./legal/legal-page/legal-page').then(m => m.LegalPage) },
  { path: 'documents',
    loadComponent: () => import('./documents/documents-page/documents-page').then(m => m.DocumentsPage) },
  { path: 'documents/:id',
    loadComponent: () => import('./documents/document-page/document-page').then(m => m.DocumentPage) },
  { path: 'demande-chercheur', canActivate: [authGuard],
    loadComponent: () => import('./account/role-request-page/role-request-page').then(m => m.RoleRequestPage) },
  { path: 'assistant',
    loadComponent: () => import('./assistant/assistant-page').then(m => m.AssistantPage) },
  { path: 'thematiques',
    loadComponent: () => import('./documents/themes-page/themes-page').then(m => m.ThemesPage) },
  { path: 'credits',
    loadComponent: () => import('./legal/credits-page/credits-page').then(m => m.CreditsPage) },
  { path: 'laboratoire/directeur',
    loadComponent: () => import('./director/director-page/director-page').then(m => m.DirectorPage) },
  { path: 'laboratoire/doctorants',
    loadComponent: () => import('./students/students-page/students-page').then(m => m.StudentsPage) },
  { path: 'laboratoire/doctorants/:slug', data: { type: 'doctorants' },
    loadComponent: () => import('./students/profile/student-profile-page/student-profile-page').then(m => m.StudentProfilePage) },
  { path: 'laboratoire/masteriens/:slug', data: { type: 'masteriens' },
    loadComponent: () => import('./students/profile/student-profile-page/student-profile-page').then(m => m.StudentProfilePage) },
  { path: 'axes',
    loadComponent: () => import('./axes/axes-page/axes-page').then(m => m.AxesPage) },
  { path: 'axes/:slug',
    loadComponent: () => import('./axes/axis-page/axis-page').then(m => m.AxisPage) },
  { path: 'evenements',
    loadComponent: () => import('./events/events-page/events-page').then(m => m.EventsPage) },
  { path: 'evenements/:slug',
    loadComponent: () => import('./events/event-page/event-page').then(m => m.EventPage) },
  { path: 'actualites',
    loadComponent: () => import('./news/news-page/news-page').then(m => m.NewsPage) },
  { path: 'actualites/:slug',
    loadComponent: () => import('./news/news-article-page/news-article-page').then(m => m.NewsArticlePage) },
  { path: 'contact',
    loadComponent: () => import('./contact/contact-page/contact-page').then(m => m.ContactPage) },
  { path: 'chercheurs',
    loadComponent: () => import('./researchers/researchers-page/researchers-page').then(m => m.ResearchersPage) },
  { path: 'chercheurs/:slug',
    loadComponent: () => import('./researchers/researcher-profile/researcher-profile').then(m => m.ResearcherProfilePage) },

  // Anciennes adresses du back-office → espace d'administration unique
  { path: 'admin-dashboard',      redirectTo: 'admin', pathMatch: 'full' },
  { path: 'dashboardRechercheur', redirectTo: 'admin', pathMatch: 'full' },

  { path: 'admin', loadChildren: () => import('./admin/admin.routes').then(m => m.ADMIN_ROUTES) },
  { path: '**',
    loadComponent: () => import('./not-found/not-found-page/not-found-page').then(m => m.NotFoundPage) },
];
