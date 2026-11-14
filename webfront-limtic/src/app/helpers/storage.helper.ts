// storage.helper.ts
// Utilitaire qui sécurise l'accès à localStorage
// contre les erreurs SSR / pre-rendering Angular

const isBrowser = (): boolean =>
  typeof window !== 'undefined' && typeof localStorage !== 'undefined';

export const StorageHelper = {
  get(key: string): string | null {
    if (!isBrowser()) return null;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },

  set(key: string, value: string): void {
    if (!isBrowser()) return;
    try {
      localStorage.setItem(key, value);
    } catch {}
  },

  remove(key: string): void {
    if (!isBrowser()) return;
    try {
      localStorage.removeItem(key);
    } catch {}
  },

  clear(): void {
    if (!isBrowser()) return;
    try {
      localStorage.clear();
    } catch {}
  }
};