import { StorageHelper } from '../helpers/storage.helper';

const KEY = 'limtic_recherches_recentes';
const MAX = 6;

/** Recherches récentes, conservées uniquement dans le navigateur de l'utilisateur. */
export const RecentSearches = {
  list(): string[] {
    try {
      const value = JSON.parse(StorageHelper.get(KEY) ?? '[]');
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, MAX) : [];
    } catch {
      return [];
    }
  },

  add(q: string): void {
    const query = q.trim();
    if (query.length < 2) return;
    const next = [query, ...this.list().filter(v => v.toLowerCase() !== query.toLowerCase())].slice(0, MAX);
    StorageHelper.set(KEY, JSON.stringify(next));
  },

  clear(): void {
    StorageHelper.remove(KEY);
  },
};
