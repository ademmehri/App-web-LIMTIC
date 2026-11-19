import { HttpErrorResponse } from '@angular/common/http';
import { Observable, OperatorFunction, catchError, map, of, startWith } from 'rxjs';

/** État d'un chargement asynchrone, exploitable directement dans un template. */
export type Loadable<T> =
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'error'; notFound: boolean };

export const LOADING = { status: 'loading' } as const;

export function toLoadable<T>(): OperatorFunction<T, Loadable<T>> {
  return (source: Observable<T>) => source.pipe(
    map(data => ({ status: 'ok', data }) as Loadable<T>),
    catchError((err: unknown) => of({
      status: 'error',
      notFound: (err instanceof HttpErrorResponse && err.status === 404)
        || (err instanceof Error && err.message === '404'),
    } as Loadable<T>)),
    startWith(LOADING as Loadable<T>),
  );
}

/** Données si le chargement a réussi, sinon `fallback`. */
export function dataOr<T>(l: Loadable<T>, fallback: T): T {
  return l.status === 'ok' ? l.data : fallback;
}
