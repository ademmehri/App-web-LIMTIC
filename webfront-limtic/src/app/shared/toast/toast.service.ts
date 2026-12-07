import { Injectable, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
  action: ToastAction | null;
}

const DURATION: Record<ToastTone, number> = { success: 5000, info: 5000, error: 8000 };

/** Notifications discrètes, annoncées par la région `aria-live` de `ToastRegion`. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  readonly toasts = signal<Toast[]>([]);

  success(message: string, action?: ToastAction): void { this.push('success', message, action); }
  info(message: string, action?: ToastAction): void { this.push('info', message, action); }
  error(message: string, action?: ToastAction): void { this.push('error', message, action); }

  dismiss(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.toasts.update(list => list.filter(t => t.id !== id));
  }

  /** Suspend la fermeture automatique tant que le pointeur ou le focus est sur le toast. */
  hold(id: number): void {
    clearTimeout(this.timers.get(id));
  }

  release(id: number): void {
    const toast = this.toasts().find(t => t.id === id);
    if (toast) this.schedule(toast);
  }

  private push(tone: ToastTone, message: string, action?: ToastAction): void {
    const toast: Toast = { id: ++this.seq, tone, message, action: action ?? null };
    this.toasts.update(list => [...list.slice(-3), toast]);
    this.schedule(toast);
  }

  private schedule(toast: Toast): void {
    if (typeof window === 'undefined') return;
    clearTimeout(this.timers.get(toast.id));
    this.timers.set(toast.id, setTimeout(() => this.dismiss(toast.id), DURATION[toast.tone] + (toast.action ? 3000 : 0)));
  }
}

/** Message d'erreur lisible à partir d'une réponse HTTP. */
export function httpErrorMessage(err: unknown, fallback: string): string {
  const e = err as { status?: number; error?: { message?: string } } | null;
  if (e?.status === 0) return 'Le serveur est injoignable. Vérifiez votre connexion puis réessayez.';
  if (e?.status === 401) return 'Votre session a expiré. Reconnectez-vous.';
  // 403 : le motif précis du serveur (règle des quatre yeux, propriété…) vaut mieux que le message générique.
  if (e?.status === 403) {
    const m = e.error?.message;
    return m && !/droits insuffisants/i.test(m) ? m : 'Vous n’avez pas les droits nécessaires pour cette action.';
  }
  if (e?.status === 413) return 'Le fichier est trop volumineux.';
  return e?.error?.message || fallback;
}
