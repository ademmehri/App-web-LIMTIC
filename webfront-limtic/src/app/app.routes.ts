import { Routes } from '@angular/router';

import { Homepage } from './homepage/homepage';
import { Dashboard } from './dashboard/dashboard';
import { Login } from './login/login';
import { adminGuard, authGuard, directorAdminGuard, guestGuard, publicationGuestGuard } from './guards/auth.guard';
import { AdminDashboard } from './admin-dashboard/admin-dashboard';
import { Publications } from './publications/publications';
import { Projects } from './projects/projects';


export const routes: Routes = [
{ path: '',                     redirectTo: 'home', pathMatch: 'full' },
{ path: 'home',                 component: Homepage },
{ path: 'auth',                 component: Login,               },
{ path: 'admin-dashboard',      component: AdminDashboard,     canActivate: [adminGuard] },
{ path: 'dashboardRechercheur', component: Dashboard },
{ path: 'publications',         component: Publications },
  { path: 'projects',             component: Projects },
{ path: 'publications/:id',
  loadComponent: () => import('./publications/publication-detail/publication-detail').then(m => m.PublicationDetail) },
{ path: 'laboratoire/directeur',
  loadComponent: () => import('./director/director-page/director-page').then(m => m.DirectorPage) },
{ path: 'admin/direction',     canActivate: [directorAdminGuard],
  loadComponent: () => import('./director/director-admin/director-admin').then(m => m.DirectorAdmin) },
{ path: 'laboratoire/doctorants',
  loadComponent: () => import('./students/students-page/students-page').then(m => m.StudentsPage) },
{ path: 'laboratoire/doctorants/:slug', data: { type: 'doctorants' },
  loadComponent: () => import('./students/profile/student-profile-page/student-profile-page').then(m => m.StudentProfilePage) },
{ path: 'laboratoire/masteriens/:slug', data: { type: 'masteriens' },
  loadComponent: () => import('./students/profile/student-profile-page/student-profile-page').then(m => m.StudentProfilePage) },
{ path: 'admin/doctorants',     canActivate: [adminGuard], data: { mode: 'admin' },
  loadComponent: () => import('./students/students-page/students-page').then(m => m.StudentsPage) },
{ path: 'axes',
  loadComponent: () => import('./axes/axes-page/axes-page').then(m => m.AxesPage) },
{ path: 'axes/:slug',
  loadComponent: () => import('./axes/axis-page/axis-page').then(m => m.AxisPage) },
{ path: 'admin/axes',          canActivate: [adminGuard],
  loadComponent: () => import('./axes/axis-admin/axis-admin').then(m => m.AxisAdmin) },
{ path: 'evenements',
  loadComponent: () => import('./events/events-page/events-page').then(m => m.EventsPage) },
{ path: 'evenements/:slug',
  loadComponent: () => import('./events/event-page/event-page').then(m => m.EventPage) },
{ path: 'contact',
  loadComponent: () => import('./contact/contact-page/contact-page').then(m => m.ContactPage) },
{ path: 'admin/evenements',    canActivate: [adminGuard],
  loadComponent: () => import('./events/admin/events-admin/events-admin').then(m => m.EventsAdmin) },
{ path: 'admin/messages',      canActivate: [adminGuard],
  loadComponent: () => import('./contact/admin/messages-admin/messages-admin').then(m => m.MessagesAdmin) },
{ path: 'admin/parametres',    canActivate: [adminGuard],
  loadComponent: () => import('./contact/admin/settings-admin/settings-admin').then(m => m.SettingsAdmin) },
{ path: 'chercheurs',
  loadComponent: () => import('./researchers/researchers-page/researchers-page').then(m => m.ResearchersPage) },
{ path: 'chercheurs/:slug',
  loadComponent: () => import('./researchers/researcher-profile/researcher-profile').then(m => m.ResearcherProfilePage) },
{ path: '**',                   redirectTo: 'home' },
];
