import { IconName } from '../../../shared/icon/icon';

export interface DtColumn<T> {
  key: string;
  label: string;
  /** Valeur utilisée pour le tri, la recherche, l'export et l'affichage par défaut. */
  value: (row: T) => string | number | null | undefined;
  sortable?: boolean;
  /** Visible par défaut (sinon : à cocher dans « Colonnes »). */
  visible?: boolean;
  /** Masquable par l'utilisateur. */
  hideable?: boolean;
  /** Colonne d'identité : titre de la carte sur mobile. */
  primary?: boolean;
  align?: 'start' | 'end';
  /** Exportée en CSV (par défaut : oui). */
  export?: boolean;
  /** Incluse dans la recherche plein texte (par défaut : oui). */
  searchable?: boolean;
  /** Largeur minimale. */
  width?: 'xs' | 'sm' | 'md' | 'lg';
}

export interface DtStat {
  label: string;
  value: number | null | undefined;
  hint?: string;
  icon?: IconName;
  /** Clic sur la tuile : applique cet onglet et ces filtres. */
  apply?: { tab?: string; filters?: Partial<Record<string, string>> };
}

export interface DtTab {
  key: string;
  label: string;
}

export interface DtFilterOption {
  value: string;
  label: string;
}

export interface DtFilter<T> {
  key: string;
  label: string;
  options: DtFilterOption[];
  /** Filtrage côté client. */
  match: (row: T, value: string) => boolean;
}

export interface DtAction<T> {
  key: string;
  label: string;
  icon?: IconName;
  danger?: boolean;
  when?: (row: T) => boolean;
}

/** Bouton contextuel d'une ligne (« Voir », « Valider », « Compléter »…). */
export interface DtPrimary {
  key: string;
  label: string;
  emphasis?: boolean;
}

export interface DtQuery {
  q: string;
  sort: string;
  page: number;
  size: number;
  tab: string;
  filters: Record<string, string>;
}

export interface DtActionEvent<T> {
  key: string;
  row: T;
}

export const PAGE_SIZES = [10, 25, 50] as const;
