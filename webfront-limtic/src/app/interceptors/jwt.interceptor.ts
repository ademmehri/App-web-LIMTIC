// jwt.interceptor.ts
import {
  HttpInterceptorFn,
  HttpRequest,
  HttpHandlerFn,
  HttpErrorResponse,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth-service';

// ── Endpoints publics : pas de token nécessaire ────────────────
const PUBLIC_ENDPOINTS = [
  '/api/domaines',
  '/api/news',
  //'/api/publications',   // si consultation publique
];

const isPublic = (url: string): boolean =>
  PUBLIC_ENDPOINTS.some(path => url.includes(path));

export const jwtInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
) => {
  const auth = inject(AuthService);

  // Ignorer les requêtes hors /api/
  if (!req.url.includes('/api/')) {
    return next(req);
  }

  // Ignorer les endpoints publics → pas de token
  if (isPublic(req.url)) {
    return next(req);
  }

  // Ignorer les endpoints d'auth → éviter boucle infinie
  const isAuthEndpoint = req.url.includes('/api/auth/');
  const token = auth.getAccessToken();

  const authReq = token && !isAuthEndpoint
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      // Sans jeton (visiteur), un 401 est une simple erreur : ni refresh ni déconnexion/redirection
      if (err.status === 401 && !isAuthEndpoint && token) {
        return auth.rafraichirToken().pipe(
          switchMap(newTokens => {
            const retryReq = req.clone({
              setHeaders: { Authorization: `Bearer ${newTokens.accessToken}` },
            });
            return next(retryReq);
          }),
          catchError(refreshErr => {
            auth.deconnecter();
            return throwError(() => refreshErr);
          })
        );
      }
      // Mot de passe provisoire non changé (BUG-13) : seule la page de changement est accessible
      if (err.status === 403 && token && (err.error as { code?: string } | null)?.code === 'MOT_DE_PASSE_PROVISOIRE') {
        auth.exigerChangementMotDePasse();
      }
      return throwError(() => err);
    })
  );
};