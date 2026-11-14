import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth-service';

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