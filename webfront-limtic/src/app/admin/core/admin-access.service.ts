import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';

import { AuthService } from '../../services/auth-service';
import { DirectorService } from '../../services/director.service';

/** Rôle dans l'espace d'administration (`null` : pas d'accès). */
export type AdminRole = 'admin' | 'director' | 'researcher';

/** Rôles qui voient tout le back-office. */
export const STAFF: readonly AdminRole[] = ['admin', 'director'];

@Injectable({ providedIn: 'root' })
export class AdminAccess {
  private readonly auth = inject(AuthService);
  private readonly directors = inject(DirectorService);

  private readonly resolved = signal<{ email: string; role: AdminRole | null } | null>(null);

  readonly role = computed<AdminRole | null>(() => {
    const r = this.resolved();
    return r && r.email === this.email() ? r.role : null;
  });
  readonly isStaff = computed(() => {
    const role = this.role();
    return role !== null && STAFF.includes(role);
  });
  readonly isAdmin = computed(() => this.role() === 'admin');

  private readonly email = computed(() => this.auth.user()?.email?.toLowerCase() ?? '');

  /**
   * Directeur du laboratoire : e-mail du compte = e-mail de sa fiche chercheur.
   * Repli pour un compte chercheur dont la fiche est celle du directeur (le rôle ROLE_DIRECTEUR est géré par resolve()).
   */
  isDirector(): Observable<boolean> {
    const email = this.email();
    if (!email) return of(false);
    return this.directors.get().pipe(
      map(d => d.chercheur.liens.email?.toLowerCase() === email),
      catchError(() => of(false)),
    );
  }

  /** Détermine le rôle de la session courante (mis en cache par compte). */
  resolve(): Observable<AdminRole | null> {
    const user = this.auth.user();
    if (!user) return of(null);
    const email = this.email();
    const cached = this.resolved();
    if (cached && cached.email === email) return of(cached.role);

    const raw = user.role?.toUpperCase() ?? '';
    const base: AdminRole | null = raw === 'ADMIN' || raw === 'ROLE_ADMIN' ? 'admin'
      : raw === 'ROLE_DIRECTEUR' || raw === 'DIRECTEUR' ? 'director'
      : raw === 'ROLE_MODERATEUR' ? 'researcher'
      : null;
    if (base === 'admin' || base === 'director') return this.store(email, base);

    return this.isDirector().pipe(
      map(director => (director ? 'director' : base)),
      tap(role => this.resolved.set({ email, role })),
    );
  }

  private store(email: string, role: AdminRole | null): Observable<AdminRole | null> {
    this.resolved.set({ email, role });
    return of(role);
  }
}
