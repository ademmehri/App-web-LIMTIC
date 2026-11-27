import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, RESPONSE_INIT, inject } from '@angular/core';
import { MonoTypeOperatorFunction, Observable, catchError, throwError } from 'rxjs';

/** « Ben Salah Karim » → « ben-salah-karim » (minuscules, sans accents). */
export function slugify(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Adresse lisible d'une fiche : `{nom-prenom}-{id}` (ex. `ben-salah-karim-12`). */
export function slugWithId(label: string, id: number): string {
  const base = slugify(label);
  return base ? `${base}-${id}` : String(id);
}

/** Identifiant porté par la fin du slug (`…-12` → 12), `null` pour un ancien slug sans identifiant. */
export function idFromSlug(slug: string): number | null {
  const m = /(?:^|-)(\d+)$/.exec(slug);
  return m ? Number(m[1]) : null;
}

/** Erreur 404 au format HttpClient : les pages l'affichent comme « introuvable ». */
export function notFound<T>(): Observable<T> {
  return throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' }));
}

/**
 * Données non fournies par le back (endpoint manquant) : la section correspondante
 * s'affiche comme indisponible, jamais avec un contenu inventé.
 */
export class EndpointMissingError extends Error {
  constructor(readonly endpoint: string) {
    super(`Endpoint manquant : ${endpoint}`);
  }
}

export function endpointMissing<T>(endpoint: string): Observable<T> {
  return throwError(() => new EndpointMissingError(endpoint));
}

/** Pose le statut HTTP 404 de la réponse rendue côté serveur (sans effet dans le navigateur). */
@Injectable({ providedIn: 'root' })
export class ResponseStatus {
  private readonly response = inject(RESPONSE_INIT, { optional: true });

  notFound(): void {
    if (this.response) this.response.status = 404;
  }

  /** Opérateur : une erreur 404 marque la réponse SSR en 404 puis est relayée telle quelle. */
  markNotFound<T>(): MonoTypeOperatorFunction<T> {
    return catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 404) this.notFound();
      return throwError(() => err);
    });
  }
}

/** `YYYY-MM-DDTHH:mm:ss` (LocalDateTime Java, sans fuseau) → ISO avec le fuseau de Tunis (+01:00). */
export function withTunisOffset(local: string | null | undefined): string {
  if (!local) return '';
  return /[zZ]|[+-]\d{2}:\d{2}$/.test(local) ? local : `${local.slice(0, 19)}+01:00`;
}
