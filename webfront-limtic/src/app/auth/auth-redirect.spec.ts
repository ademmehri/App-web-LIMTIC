import { AuthResponse } from '../models/auth.model';
import { authErrorMessage, destinationAfterLogin } from './auth-redirect';

const user = (role: AuthResponse['role']) => ({ role } as AuthResponse);

describe('destinationAfterLogin', () => {
  it('reprend la page demandée avant connexion', () => {
    expect(destinationAfterLogin(user('ADMIN'), '/admin/rapport/2026/controles')).toBe('/admin/rapport/2026/controles');
  });

  it('refuse une redirection externe ou vers /auth', () => {
    expect(destinationAfterLogin(user('ROLE_UTILISATEUR'), '//exemple.com')).toBe('/publications');
    expect(destinationAfterLogin(user('ROLE_UTILISATEUR'), 'https://exemple.com')).toBe('/publications');
    expect(destinationAfterLogin(user('ADMIN'), '/auth?mode=inscription')).toBe('/admin');
  });

  it('redirige selon le rôle sans page demandée', () => {
    expect(destinationAfterLogin(user('ROLE_UTILISATEUR'), null)).toBe('/publications');
    expect(destinationAfterLogin(user('ROLE_MODERATEUR'), null)).toBe('/admin');
  });
});

describe('authErrorMessage', () => {
  it('ne révèle pas si l’e-mail existe', () => {
    expect(authErrorMessage({ status: 401, error: { message: 'Utilisateur introuvable' } }, 'connexion')).toBe('E-mail ou mot de passe incorrect.');
    expect(authErrorMessage({ status: 404 }, 'connexion')).toBe('E-mail ou mot de passe incorrect.');
  });

  it('signale un compte désactivé et les tentatives trop nombreuses', () => {
    expect(authErrorMessage({ status: 401, error: { code: 'COMPTE_DESACTIVE' } }, 'connexion')).toContain('désactivé');
    expect(authErrorMessage({ status: 429 }, 'connexion')).toBe('Trop de tentatives, réessayez dans quelques minutes.');
  });

  it('refuse un compte Google non autorisé', () => {
    expect(authErrorMessage({ status: 403 }, 'google')).toBe('Ce compte Google n’est pas autorisé.');
  });
});
