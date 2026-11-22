import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth-service';
import { destinationAfterLogin } from '../auth/auth-redirect';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (auth.isLogged()) return true;
  return router.createUrlTree(['/auth'], { queryParams: { redirect: state.url } });
};

export const guestGuard: CanActivateFn = route => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return true;
  return router.parseUrl(destinationAfterLogin(auth.user(), route.queryParamMap.get('redirect')));
};

export const publicationGuestGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return true;
  return router.createUrlTree(['/publications']);
};
