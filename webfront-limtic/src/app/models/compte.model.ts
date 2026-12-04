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

export type Role = 'ROLE_UTILISATEUR' | 'ROLE_MODERATEUR' | 'ROLE_GESTIONNAIRE' | 'ROLE_DIRECTEUR' | 'ROLE_ADMIN';

export const ROLE_LABEL: Record<Role, string> = {
  ROLE_ADMIN: 'Administrateur',
  ROLE_DIRECTEUR: 'Directeur',
  ROLE_GESTIONNAIRE: 'Gestionnaire',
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
}
