import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { StorageHelper } from '../helpers/storage.helper';
import { Lang, MESSAGES, Messages } from './messages';

const STORAGE_KEY = 'limtic_lang';

/**
 * Service de langue minimal (FR par défaut).
 * Compatible SSR : localStorage passe par StorageHelper, et l'attribut
 * <html lang> est mis à jour via DOCUMENT (pas d'accès direct à `document`).
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly doc = inject(DOCUMENT);

  readonly languages: readonly Lang[] = ['fr', 'en'];
  readonly lang = signal<Lang>(this.initialLang());
  readonly t = computed<Messages>(() => MESSAGES[this.lang()]);
  /** Locale pour les pipes de date / nombre */
  readonly locale = computed(() => (this.lang() === 'fr' ? 'fr-FR' : 'en-GB'));

  constructor() {
    this.doc.documentElement.lang = this.lang();
  }

  setLang(lang: Lang): void {
    this.lang.set(lang);
    StorageHelper.set(STORAGE_KEY, lang);
    this.doc.documentElement.lang = lang;
  }

  private initialLang(): Lang {
    const saved = StorageHelper.get(STORAGE_KEY);
    return saved === 'en' ? 'en' : 'fr';
  }
}
