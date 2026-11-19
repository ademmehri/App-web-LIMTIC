import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../services/auth-service';
import { DirectorService } from '../services/director.service';

export const authGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (auth.isLogged()) return true;
  router.navigate(['/auth']);
  return false;
};

export const guestGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return true;
  // Redirect based on user role
  const destination = auth.isAdmin() ? '/admin-dashboard' : '/dashboardRechercheur';
  router.navigate([destination]);
  return false;
};

export const adminGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (auth.isLogged() && auth.isAdmin()) return true;
  if (!auth.isLogged()) {
    router.navigate(['/auth']);
  } else {
    router.navigate(['/dashboardRechercheur']);
  }
  return false;
};

export const publicationAuthGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (auth.isLogged()) return true;
  router.navigate(['/auth']);
  return false;
};

export const publicationGuestGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return true;
  router.navigate(['/publications']);
  return false;
};
/**
 * Administration de la direction : super-administrateur, ou directeur
 * lui-même (adresse e-mail du compte = e-mail de sa fiche chercheur).
 * Le back doit refaire ce contrôle sur PUT /api/admin/laboratoire/directeur.
 */
export const directorAdminGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return router.createUrlTree(['/auth']);
  if (auth.isAdmin()) return true;
  const email = auth.user()?.email?.toLowerCase();
  return inject(DirectorService).get().pipe(
    map(d => (!!email && d.chercheur.liens.email?.toLowerCase() === email) || router.createUrlTree(['/dashboardRechercheur'])),
    catchError(() => of(router.createUrlTree(['/dashboardRechercheur']))),
  );
};
