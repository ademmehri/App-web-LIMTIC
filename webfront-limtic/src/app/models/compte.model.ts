export interface Compte {
  id: number;
  email: string;
  nom: string;
  prenom: string;
  role: Role;
  /** Compte actif (le back expose `actif`, pas `verified`). */
  actif: boolean;
  dateCreation: string | null;
}

export type Role = 'ROLE_UTILISATEUR' | 'ROLE_MODERATEUR' | 'ROLE_ADMIN' | 'ROLE_DIRECTEUR';

export const ROLE_LABEL: Record<Role, string> = {
  ROLE_DIRECTEUR: 'Directeur',
  ROLE_ADMIN: 'Administrateur',
  ROLE_MODERATEUR: 'Chercheur',
  ROLE_UTILISATEUR: 'Utilisateur',
};

/** POST /api/admin/comptes (CreationCompteAdminRequest). */
export interface CompteCreation {
  nom: string;
  prenom: string;
  email: string;
  motDePasse: string;
  role: Role;
  /** Mot de passe choisi par l'administration : à changer à la première connexion. */
  motDePasseProvisoire?: boolean;
}
