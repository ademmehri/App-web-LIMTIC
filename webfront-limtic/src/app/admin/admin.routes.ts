import { Routes } from '@angular/router';

import { adminAreaGuard, adminOnlyGuard, staffGuard } from './core/admin.guards';

const legacy = () => import('../admin-dashboard/admin-dashboard').then(m => m.AdminDashboard);
const students = () => import('../students/students-page/students-page').then(m => m.StudentsPage);
const myPublications = () => import('./pages/my-publications/my-publications-page').then(m => m.MyPublicationsPage);

/** Espace d'administration : `/admin/...`, un seul layout, menu et accès selon le rôle. */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    canActivate: [adminAreaGuard],
    loadComponent: () => import('./layout/admin-layout/admin-layout').then(m => m.AdminLayout),
    children: [
      { path: '', pathMatch: 'full', data: { title: 'Tableau de bord' },
        loadComponent: () => import('./pages/dashboard/dashboard-page').then(m => m.DashboardPage) },

      // ── Membres ────────────────────────────────────────────────────
      { path: 'chercheurs', canActivate: [staffGuard], data: { title: 'Chercheurs', section: 'Membres', legacySection: 'chercheurs' }, loadComponent: legacy },
      { path: 'doctorants', canActivate: [staffGuard], data: { title: 'Doctorants', section: 'Membres', mode: 'admin' }, loadComponent: students },
      { path: 'masteriens', canActivate: [staffGuard], data: { title: 'Mastériens', section: 'Membres', mode: 'admin', type: 'masteriens' }, loadComponent: students },
      { path: 'cadres', canActivate: [staffGuard],
        data: { title: 'Cadres', section: 'Membres', upcoming: 'La gestion des cadres équivalents assistant arrive avec les écrans des membres.' },
        loadComponent: () => import('./pages/upcoming/upcoming-page').then(m => m.UpcomingPage) },
      { path: 'comptes', canActivate: [staffGuard], data: { title: 'Comptes', section: 'Membres', legacySection: 'comptes' }, loadComponent: legacy },

      // ── Production scientifique ────────────────────────────────────
      { path: 'publications', canActivate: [staffGuard], data: { title: 'Publications', section: 'Production scientifique', legacySection: 'publications' }, loadComponent: legacy },
      { path: 'axes', canActivate: [staffGuard], data: { title: 'Axes de recherche', section: 'Production scientifique', legacySection: 'axes' }, loadComponent: legacy },
      { path: 'axes/contenu', canActivate: [staffGuard], data: { title: 'Pages des axes', section: 'Production scientifique' },
        loadComponent: () => import('../axes/axis-admin/axis-admin').then(m => m.AxisAdmin) },
      { path: 'projets', data: { title: 'Projets', section: 'Production scientifique' },
        loadComponent: () => import('../gestion-projets/gestion-projets').then(m => m.GestionProjets) },

      // ── Vie du laboratoire ─────────────────────────────────────────
      { path: 'evenements', canActivate: [staffGuard], data: { title: 'Événements', section: 'Vie du laboratoire' },
        loadComponent: () => import('../events/admin/events-admin/events-admin').then(m => m.EventsAdmin) },
      { path: 'actualites', data: { title: 'Actualités', section: 'Vie du laboratoire' },
        loadComponent: () => import('../gestion-news/gestion-news').then(m => m.GestionNews) },
      { path: 'accueil', canActivate: [adminOnlyGuard], data: { title: 'Page d’accueil', section: 'Vie du laboratoire' },
        loadComponent: () => import('../gestion-home/gestion-home').then(m => m.GestionHome) },
      { path: 'messages', canActivate: [staffGuard], data: { title: 'Messages de contact', section: 'Vie du laboratoire' },
        loadComponent: () => import('../contact/admin/messages-admin/messages-admin').then(m => m.MessagesAdmin) },

      // ── Système ────────────────────────────────────────────────────
      { path: 'audit', canActivate: [staffGuard], data: { title: 'Journal d’audit', section: 'Système' },
        loadComponent: () => import('./pages/audit/audit-page').then(m => m.AuditPage) },
      { path: 'parametres', canActivate: [staffGuard], data: { title: 'Paramètres', section: 'Système' },
        loadComponent: () => import('../contact/admin/settings-admin/settings-admin').then(m => m.SettingsAdmin) },
      { path: 'parametres/direction', canActivate: [staffGuard], data: { title: 'Direction du laboratoire', section: 'Système' },
        loadComponent: () => import('../director/director-admin/director-admin').then(m => m.DirectorAdmin) },

      // ── Espace du chercheur ────────────────────────────────────────
      { path: 'mes-publications', data: { title: 'Mes publications', section: 'Mon espace' }, loadComponent: myPublications },
      { path: 'publications/nouvelle', data: { title: 'Soumettre une publication', section: 'Mon espace', submit: true }, loadComponent: myPublications },
      { path: 'mes-etudiants', data: { title: 'Mes étudiants', section: 'Mon espace' },
        loadComponent: () => import('./pages/my-students/my-students-page').then(m => m.MyStudentsPage) },
      { path: 'profil', data: { title: 'Mon profil', section: 'Mon espace' },
        loadComponent: () => import('./pages/profile/profile-page').then(m => m.ProfilePage) },

      { path: 'direction', redirectTo: 'parametres/direction', pathMatch: 'full' },
      { path: '**', redirectTo: '' },
    ],
  },
];
