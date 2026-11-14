import { Routes } from '@angular/router';

import { Homepage } from './homepage/homepage';
import { Dashboard } from './dashboard/dashboard';
import { Login } from './login/login';
import { adminGuard, authGuard, guestGuard, publicationGuestGuard } from './guards/auth.guard';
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
{ path: '**',                   redirectTo: 'home' },
];
