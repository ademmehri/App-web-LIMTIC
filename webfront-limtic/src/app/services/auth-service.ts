import { environment } from '../../environments/environment';
import { Injectable, signal, computed } from '@angular/core';
import { HttpClient }                    from '@angular/common/http';
import { Router }                        from '@angular/router';
import { Observable, tap, catchError, throwError } from 'rxjs';
import { StorageHelper } from '../helpers/storage.helper';  // ← déjà importé
import {
  AuthResponse,
  ConnexionRequest,
  GoogleConnexionRequest,
  InscriptionRequest,
  RefreshTokenRequest,
  TOKEN_KEYS,
} from '../models/auth.model';

@Injectable({ providedIn: 'root' })
export class AuthService {

  private readonly BASE = `${environment.apiUrl}/auth`;
 private readonly COMPTE   = `${environment.apiUrl}/compte`;
  private _user = signal<AuthResponse | null>(this.loadUser());
  readonly user     = this._user.asReadonly();
  readonly isLogged = computed(() => !!this._user());
// auth.service.ts
readonly isAdmin = computed(() => {
  const role = this._user()?.role?.toUpperCase() ?? '';
  return role === 'ADMIN' || role === 'ROLE_ADMIN' || role === 'ROLE_DIRECTEUR'; // le directeur hérite de l'administration
});
  /** Mot de passe provisoire : la session ne donne accès qu'à la page de changement (BUG-13). */
  readonly mustChangePassword = computed(() => !!this._user()?.motDePasseProvisoire);

  constructor(private http: HttpClient, private router: Router) {}

  inscrire(payload: InscriptionRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.BASE}/inscription`, payload).pipe(
      tap(res => this.saveSession(res))
    );
  }

  connecter(payload: ConnexionRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.BASE}/connexion`, payload).pipe(
      tap(res => this.saveSession(res))
    );
  }

  /**
   * POST /api/auth/google : le serveur vérifie le jeton Google et renvoie les mêmes jetons que la connexion
   * classique. Aucune session n'est créée à partir du seul jeton Google.
   */
  connecterAvecGoogle(payload: GoogleConnexionRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.BASE}/google`, payload).pipe(
      tap(res => this.saveSession(res))
    );
  }

  rafraichirToken(): Observable<AuthResponse> {
    const refreshToken = this.getRefreshToken();
    if (!refreshToken) return throwError(() => new Error('No refresh token'));

    const payload: RefreshTokenRequest = { refreshToken };
    return this.http.post<AuthResponse>(`${this.BASE}/refresh-token`, payload).pipe(
      tap(res => this.saveSession(res)),
      catchError(err => {
        this.deconnecter();
        return throwError(() => err);
      })
    );
  }

  deconnecter(): void {
    const token = this.getAccessToken();
    if (token) {
      this.http.post(`${this.BASE}/deconnexion`, {}).subscribe({ error: () => {} });
    }
    this.clearSession();
    this.router.navigate(['/auth']);
  }

  // ── Avant : localStorage.getItem(...)
  // ── Après : StorageHelper.get(...)
  getAccessToken():  string | null { return StorageHelper.get(TOKEN_KEYS.ACCESS);  }
  getRefreshToken(): string | null { return StorageHelper.get(TOKEN_KEYS.REFRESH); }

  private saveSession(res: AuthResponse): void {
    // ── Avant : localStorage.setItem(...)
    // ── Après : StorageHelper.set(...)
    StorageHelper.set(TOKEN_KEYS.ACCESS,  res.accessToken);
    StorageHelper.set(TOKEN_KEYS.REFRESH, res.refreshToken);
    StorageHelper.set(TOKEN_KEYS.USER,    JSON.stringify(res));
    this._user.set(res);
  }

  private clearSession(): void {
    // ── Avant : localStorage.removeItem(...)
    // ── Après : StorageHelper.remove(...)
    StorageHelper.remove(TOKEN_KEYS.ACCESS);
    StorageHelper.remove(TOKEN_KEYS.REFRESH);
    StorageHelper.remove(TOKEN_KEYS.USER);
    this._user.set(null);
  }

  private loadUser(): AuthResponse | null {
    try {
      // ── Avant : localStorage.getItem(...)
      // ── Après : StorageHelper.get(...)
      const raw = StorageHelper.get(TOKEN_KEYS.USER);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  modifierProfil(payload: { nom: string; prenom: string; email: string }): Observable<any> {
  return this.http.put<any>(`${this.COMPTE}/moi`, payload).pipe(
    tap(res => {
      // Le backend retourne maintenant un AuthResponse complet
      // avec un nouveau token contenant le nouvel email
      if (res.accessToken) {
        this.saveSession(res);  // ← sauvegarde le nouveau token
      }
    })
  );
}

  /**
   * Le serveur a répondu 403 MOT_DE_PASSE_PROVISOIRE : la session est marquée et l'utilisateur est envoyé
   * sur la page de changement du mot de passe.
   */
  exigerChangementMotDePasse(): void {
    const user = this._user();
    if (!user) return;
    if (!user.motDePasseProvisoire) this.saveSession({ ...user, motDePasseProvisoire: true });
    if (!this.router.url.startsWith('/changer-mot-de-passe')) this.router.navigateByUrl('/changer-mot-de-passe');
  }

  // PUT /api/compte/moi/mot-de-passe
  changerMotDePasse(ancienMotDePasse: string, nouveauMotDePasse: string): Observable<any> {
    return this.http.put<any>(
      `${this.COMPTE}/moi/mot-de-passe`,
      { ancienMotDePasse, nouveauMotDePasse }
    );
  }
}