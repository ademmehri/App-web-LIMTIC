import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Observable, map } from 'rxjs';

import { AuthService } from '../../services/auth-service';
import { ToastService } from '../../shared/toast/toast.service';
import { AdminAccess, AdminRole } from './admin-access.service';

function allow(roles: readonly AdminRole[] | null): CanActivateFn {
  return (_route, state): boolean | UrlTree | Observable<boolean | UrlTree> => {
    const router = inject(Router);
    const toast = inject(ToastService);
    const auth = inject(AuthService);
    if (!auth.isLogged()) return router.createUrlTree(['/auth'], { queryParams: { redirect: state.url } });
    if (auth.mustChangePassword()) return router.createUrlTree(['/changer-mot-de-passe'], { queryParams: { redirect: state.url } });
    return inject(AdminAccess).resolve().pipe(map(role => {
      if (role === null) {
        toast.info('L’espace d’administration est réservé aux membres du laboratoire.');
        return router.createUrlTree(['/home']);
      }
      if (roles && !roles.includes(role)) {
        toast.info('Cette page est réservée à l’administration du laboratoire.');
        return router.createUrlTree(['/admin']);
      }
      return true;
    }));
  };
}

/** Membres du laboratoire : administrateur, directeur, chercheur. */
export const adminAreaGuard: CanActivateFn = allow(null);

/** Administrateur et directeur. */
export const staffGuard: CanActivateFn = allow(['admin', 'director']);

/** Administrateur uniquement. */
export const adminOnlyGuard: CanActivateFn = allow(['admin']);
