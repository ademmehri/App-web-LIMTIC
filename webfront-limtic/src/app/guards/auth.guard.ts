import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth-service';

export const authGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (auth.isLogged()) return true;
  return router.createUrlTree(['/auth']);
};

export const guestGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return true;
  const destination = auth.user()?.role === 'ROLE_UTILISATEUR' ? '/publications' : '/admin';
  return router.createUrlTree([destination]);
};

export const publicationGuestGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return true;
  return router.createUrlTree(['/publications']);
};
