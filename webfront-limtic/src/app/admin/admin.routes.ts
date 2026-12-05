import { Routes } from '@angular/router';

import { adminAreaGuard, adminOnlyGuard, staffGuard } from './core/admin.guards';
import { unsavedSettingsGuard } from './settings/settings-guard';

const students = () => import('./members/students-admin/students-admin').then(m => m.StudentsAdmin);
const publications = () => import('./publications/publications-admin/publications-admin').then(m => m.PublicationsAdmin);
const wizard = () => import('./publications/publication-wizard/publication-wizard').then(m => m.PublicationWizard);
const settings = () => import('./settings/settings-page/settings-page').then(m => m.SettingsPage);
const reportDashboard = () => import('./report/report-dashboard/report-dashboard').then(m => m.ReportDashboard);
const reportForms = () => import('./report/forms/report-forms-page/report-forms-page').then(m => m.ReportFormsPage);
const projectEditor = () => import('./projects/project-editor/project-editor').then(m => m.ProjectEditor);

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
      { path: 'chercheurs', canActivate: [staffGuard], data: { title: 'Chercheurs', section: 'Membres' },
        loadComponent: () => import('./members/researchers-admin/researchers-admin').then(m => m.ResearchersAdmin) },
      { path: 'doctorants', canActivate: [staffGuard], data: { title: 'Doctorants', section: 'Membres', type: 'doctorants' }, loadComponent: students },
      { path: 'masteriens', canActivate: [staffGuard], data: { title: 'Mastériens', section: 'Membres', type: 'masteriens' }, loadComponent: students },
      { path: 'cadres', canActivate: [staffGuard], data: { title: 'Cadres équivalents assistant', section: 'Membres' },
        loadComponent: () => import('./members/cadres-admin/cadres-admin').then(m => m.CadresAdmin) },
      { path: 'comptes', canActivate: [staffGuard], data: { title: 'Comptes', section: 'Membres' },
        loadComponent: () => import('./members/accounts-admin/accounts-admin').then(m => m.AccountsAdmin) },
      { path: 'etablissements', canActivate: [staffGuard], data: { title: 'Établissements', section: 'Membres' },
        loadComponent: () => import('./members/etablissements-admin/etablissements-admin').then(m => m.EtablissementsAdmin) },

      // ── Production scientifique ────────────────────────────────────
      { path: 'publications', canActivate: [staffGuard], data: { title: 'Publications', section: 'Production scientifique' }, loadComponent: publications },
      { path: 'documents', data: { title: 'Documents', section: 'Production scientifique' },
        loadComponent: () => import('./documents/documents-page/documents-page').then(m => m.DocumentsPage) },
      { path: 'documents/televerser', data: { title: 'Téléverser des documents', section: 'Documents' },
        loadComponent: () => import('./documents/documents-upload-page/documents-upload-page').then(m => m.DocumentsUploadPage) },
      { path: 'documents/:id', canDeactivate: [unsavedSettingsGuard], data: { title: 'Vérifier un document', section: 'Documents' },
        loadComponent: () => import('./documents/document-review-page/document-review-page').then(m => m.DocumentReviewPage) },
      { path: 'axes', canActivate: [staffGuard], data: { title: 'Axes de recherche', section: 'Production scientifique' },
        loadComponent: () => import('./publications/axes-admin/axes-admin').then(m => m.AxesAdmin) },
      { path: 'axes/:id', canActivate: [staffGuard], data: { title: 'Modifier un axe', section: 'Axes de recherche' },
        loadComponent: () => import('../axes/axis-admin/axis-admin').then(m => m.AxisAdmin) },
      { path: 'projets', data: { title: 'Projets', section: 'Production scientifique' },
        loadComponent: () => import('./projects/projects-admin/projects-admin').then(m => m.ProjectsAdmin) },
      { path: 'projets/nouveau', canActivate: [staffGuard], canDeactivate: [unsavedSettingsGuard], data: { title: 'Nouveau projet', section: 'Projets' }, loadComponent: projectEditor },
      { path: 'projets/:id', data: { title: 'Projet', section: 'Projets' },
        loadComponent: () => import('./projects/project-admin-page/project-admin-page').then(m => m.ProjectAdminPage) },
      { path: 'projets/:id/modifier', canDeactivate: [unsavedSettingsGuard], data: { title: 'Modifier un projet', section: 'Projets' }, loadComponent: projectEditor },

      // ── Rapport annuel ─────────────────────────────────────────────
      { path: 'rapport', data: { title: 'Rapport d’activité', section: 'Rapport annuel' }, loadComponent: reportDashboard },
      { path: 'rapport/:annee', data: { title: 'Rapport d’activité', section: 'Rapport annuel' }, loadComponent: reportDashboard },
      { path: 'rapport/:annee/campagne', data: { title: 'Campagne {annee}', section: 'Rapport d’activité' },
        loadComponent: () => import('./report/campaign-page/campaign-page').then(m => m.CampaignPage) },
      { path: 'rapport/:annee/formulaires', data: { title: 'Formulaires {annee}', section: 'Rapport d’activité' }, loadComponent: reportForms },
      { path: 'rapport/:annee/formulaires/:code', data: { title: 'Formulaires {annee}', section: 'Rapport d’activité' }, loadComponent: reportForms },
      { path: 'rapport/:annee/validation', canActivate: [staffGuard], data: { title: 'Validation {annee}', section: 'Rapport d’activité' },
        loadComponent: () => import('./report/validation/validation-page/validation-page').then(m => m.ValidationPage) },
      { path: 'rapport/:annee/controles', canActivate: [staffGuard], data: { title: 'Contrôles {annee}', section: 'Rapport d’activité' },
        loadComponent: () => import('./report/checks/report-checks-page/report-checks-page').then(m => m.ReportChecksPage) },
      { path: 'rapport/:annee/recapitulatif', data: { title: 'Récapitulatif {annee}', section: 'Rapport d’activité' },
        loadComponent: () => import('./report/summary/report-summary-page/report-summary-page').then(m => m.ReportSummaryPage) },
      { path: 'rapport/:annee/apercu', canActivate: [staffGuard], data: { title: 'Aperçu {annee}', section: 'Rapport d’activité' },
        loadComponent: () => import('./report/preview/report-preview-page/report-preview-page').then(m => m.ReportPreviewPage) },
      { path: 'rapport/:annee/rapports', canActivate: [staffGuard], data: { title: 'Rapports {annee}', section: 'Rapport d’activité' },
        loadComponent: () => import('./report/files/report-files-page/report-files-page').then(m => m.ReportFilesPage) },
      { path: 'rapports', pathMatch: 'full', redirectTo: () => `rapport/${new Date().getFullYear()}/rapports` },

      // ── Vie du laboratoire ─────────────────────────────────────────
      { path: 'evenements', canActivate: [staffGuard], data: { title: 'Événements', section: 'Vie du laboratoire' },
        loadComponent: () => import('./events/events-admin-page/events-admin-page').then(m => m.EventsAdminPage) },
      { path: 'evenements/:id', canActivate: [staffGuard], data: { title: 'Modifier un événement', section: 'Événements' },
        loadComponent: () => import('./events/event-editor/event-editor').then(m => m.EventEditor) },
      { path: 'actualites', data: { title: 'Actualités', section: 'Vie du laboratoire' },
        loadComponent: () => import('./news/news-admin/news-admin').then(m => m.NewsAdmin) },
      { path: 'accueil', canActivate: [adminOnlyGuard], data: { title: 'Page d’accueil', section: 'Vie du laboratoire' },
        loadComponent: () => import('../gestion-home/gestion-home').then(m => m.GestionHome) },
      { path: 'messages', canActivate: [staffGuard], data: { title: 'Messages', section: 'Vie du laboratoire' },
        loadComponent: () => import('./messages/inbox-page/inbox-page').then(m => m.InboxPage) },

      // ── Système ────────────────────────────────────────────────────
      { path: 'journal', canActivate: [staffGuard], data: { title: 'Journal d’audit', section: 'Système' },
        loadComponent: () => import('./audit/audit-log-page/audit-log-page').then(m => m.AuditLogPage) },
      { path: 'import', data: { title: 'Import de données', section: 'Système' },
        loadComponent: () => import('./import/import-wizard/import-wizard').then(m => m.ImportWizard) },
      { path: 'parametres', data: { title: 'Paramètres', section: 'Système' }, canDeactivate: [unsavedSettingsGuard], loadComponent: settings },
      { path: 'parametres/:onglet', data: { title: 'Paramètres', section: 'Système' }, canDeactivate: [unsavedSettingsGuard], loadComponent: settings },

      // ── Espace du chercheur ────────────────────────────────────────
      { path: 'mes-publications', data: { title: 'Mes publications', section: 'Mon espace' }, loadComponent: publications },
      { path: 'publications/nouvelle', data: { title: 'Nouvelle publication', section: 'Publications' }, loadComponent: wizard },
      { path: 'publications/:id/modifier', data: { title: 'Modifier une publication', section: 'Publications' }, loadComponent: wizard },
      { path: 'mes-etudiants', data: { title: 'Mes étudiants', section: 'Mon espace' },
        loadComponent: () => import('./pages/my-students/my-students-page').then(m => m.MyStudentsPage) },

      { path: 'direction', redirectTo: 'parametres/direction', pathMatch: 'full' },
      { path: 'audit', redirectTo: 'journal', pathMatch: 'full' },
      { path: 'profil', redirectTo: 'parametres/compte', pathMatch: 'full' },
      { path: '**', redirectTo: '' },
    ],
  },
];
