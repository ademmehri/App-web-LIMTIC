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

/** Page de changement du mot de passe : seulement pour une session dont le mot de passe est provisoire. */
export const passwordChangeGuard: CanActivateFn = route => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return router.createUrlTree(['/auth']);
  if (auth.mustChangePassword()) return true;
  return router.parseUrl(destinationAfterLogin(auth.user(), route.queryParamMap.get('redirect')));
};

export const publicationGuestGuard: CanActivateFn = () => {
  const auth   = inject(AuthService);
  const router = inject(Router);
  if (!auth.isLogged()) return true;
  return router.createUrlTree(['/publications']);
};
