// ── REQUESTS ────────────────────────────────────────────────────────────────

export interface InscriptionRequest {
  nom:        string;
  prenom:     string;
  email:      string;
  motDePasse: string;
  domaineIds: number[];   // obligatoire dans l'appel, optionnel côté back
  /** Solution du captcha ALTCHA (vérifiée par le back, usage unique). */
  captchaToken: string | null;
}

export interface ConnexionRequest {
  email: string;
  motDePasse: string;
}

/** POST /api/auth/google : jeton d'identité renvoyé par Google Identity Services. */
export interface GoogleConnexionRequest {
  credential: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

// ── RESPONSES ────────────────────────────────────────────────────────────────

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;          // "Bearer"
  expiresIn: number;          // seconds
  email: string;
  nom: string;
  prenom: string;
  role: 'ROLE_MODERATEUR' | 'ADMIN' | 'ROLE_UTILISATEUR';
  /** Connexion Google : compte créé à cette occasion (étape « centres d'intérêt »). */
  nouveauCompte?: boolean;
  /** Mot de passe provisoire (premier administrateur, compte créé par l'administration) : à changer avant tout accès. */
  motDePasseProvisoire?: boolean;
}

// ── TOKEN STORAGE KEYS ───────────────────────────────────────────────────────

export const TOKEN_KEYS = {
  ACCESS:  'limtic_access_token',
  REFRESH: 'limtic_refresh_token',
  USER:    'limtic_user',
} as const;