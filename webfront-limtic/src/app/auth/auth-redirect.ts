import { AuthResponse } from '../models/auth.model';

/**
 * Page d'arrivée après connexion : la page demandée avant connexion (`?redirect=`, chemin interne seulement),
 * sinon selon le rôle, comme avant la refonte : utilisateur → publications, autres rôles → administration.
 * Un mot de passe provisoire mène d'abord à la page de changement (BUG-13).
 */
export function destinationAfterLogin(user: AuthResponse | null, redirect: string | null): string {
  if (user?.motDePasseProvisoire) return '/changer-mot-de-passe';
  if (redirect && /^\/(?!\/)/.test(redirect) && !redirect.startsWith('/auth') && !/[\\\s]/.test(redirect)) return redirect;
  return user?.role === 'ROLE_UTILISATEUR' ? '/publications' : '/admin';
}

export type AuthErrorContext = 'connexion' | 'inscription' | 'google';

/**
 * Messages d'erreur génériques : une connexion refusée ne dit jamais si l'e-mail existe, et le texte brut du
 * serveur n'est pas affiché (il peut contenir des détails techniques).
 */
export function authErrorMessage(err: unknown, context: AuthErrorContext): string {
  const e = err as { status?: number; error?: { code?: string; message?: string } } | null;
  const status = e?.status ?? -1;
  const hint = `${e?.error?.code ?? ''} ${e?.error?.message ?? ''}`.toLowerCase();
  if (status === 0) return 'Impossible de contacter le serveur. Vérifiez votre connexion puis réessayez.';
  if (status === 429) return 'Trop de tentatives, réessayez dans quelques minutes.';
  if (/desactiv|désactiv|disabled|locked/.test(hint)) return 'Votre compte est désactivé. Contactez l’administrateur.';
  if (context === 'google') {
    if (status === 401 || status === 403) return 'Ce compte Google n’est pas autorisé.';
    return 'La connexion avec Google n’a pas abouti. Réessayez dans un instant.';
  }
  if (context === 'inscription') {
    if (status === 409) return 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou utilisez une autre adresse.';
    if (status === 400) return 'Certaines informations ne sont pas valides. Vérifiez les champs puis réessayez.';
    return 'L’inscription n’a pas abouti. Réessayez dans un instant.';
  }
  if (status === 400 || status === 401 || status === 404) return 'E-mail ou mot de passe incorrect.';
  if (status === 403) return 'Votre compte est désactivé. Contactez l’administrateur.';
  return 'La connexion n’a pas abouti. Réessayez dans un instant.';
}
