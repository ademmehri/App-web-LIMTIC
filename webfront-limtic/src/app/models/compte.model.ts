export interface Compte {
  id: number;
  email: string;
  nom: string;
  prenom: string;
  role: Role;
  verified: boolean;
}

export type Role = 'ROLE_UTILISATEUR' | 'ROLE_MODERATEUR' | 'ROLE_ADMIN';