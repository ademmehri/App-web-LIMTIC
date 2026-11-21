import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { DirectorAdmin } from '../../../director/director-admin/director-admin';
import { Icon, IconName } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminAccess, AdminRole } from '../../core/admin-access.service';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { AccountSettings } from '../account-settings/account-settings';
import { ContactSettingsTab } from '../contact-settings/contact-settings';
import { GeneralSettings } from '../general-settings/general-settings';
import { LabPresentationAdmin } from '../lab-presentation-admin/lab-presentation-admin';
import { LegalPagesAdmin } from '../legal-pages-admin/legal-pages-admin';
import { SeoSettings } from '../seo-settings/seo-settings';
import { LeaveGuarded } from '../settings-guard';
import { SETTINGS_TAB } from '../settings-tab';
import { SocialLinksForm } from '../social-links-form/social-links-form';
import { UnsavedChangesBar } from '../unsaved-changes-bar/unsaved-changes-bar';

export type SettingsTabKey = 'general' | 'laboratoire' | 'coordonnees' | 'reseaux' | 'referencement' | 'pages-legales' | 'direction' | 'compte';

interface TabDef {
  key: SettingsTabKey;
  label: string;
  icon: IconName;
  roles: AdminRole[];
  intro: string;
}

const TABS: TabDef[] = [
  { key: 'general', label: 'Général', icon: 'settings', roles: ['admin'], intro: 'Identité du laboratoire et logos affichés sur tout le site.' },
  { key: 'laboratoire', label: 'Le laboratoire', icon: 'building', roles: ['admin', 'director'], intro: 'Contenu de la page « Le laboratoire » et du bloc « À propos » de l’accueil.' },
  { key: 'coordonnees', label: 'Coordonnées', icon: 'pin', roles: ['admin'], intro: 'Moyens de contact et adresse affichés sur la page Contact et dans le pied de page.' },
  { key: 'reseaux', label: 'Réseaux sociaux', icon: 'globe', roles: ['admin'], intro: 'Pages officielles du laboratoire sur les réseaux.' },
  { key: 'referencement', label: 'Référencement', icon: 'search', roles: ['admin'], intro: 'Présentation du site dans les moteurs de recherche et lors des partages.' },
  { key: 'pages-legales', label: 'Pages légales', icon: 'shield', roles: ['admin', 'director'], intro: 'Politique de confidentialité et mentions légales : contenu, validation et champs à compléter par le laboratoire.' },
  { key: 'direction', label: 'Direction', icon: 'award', roles: ['admin', 'director'], intro: 'Contenu de la page publique « Mot du directeur ».' },
  { key: 'compte', label: 'Mon compte', icon: 'user', roles: ['admin', 'director', 'researcher'], intro: 'Vos informations de connexion et votre mot de passe.' },
];

/**
 * Paramètres (`/admin/parametres/:onglet`) : un onglet par rubrique, enregistrement commun,
 * barre « Modifications non enregistrées » et confirmation avant de quitter.
 */
@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ConfirmDialog, UnsavedChangesBar, GeneralSettings, LabPresentationAdmin, ContactSettingsTab, SocialLinksForm, SeoSettings, LegalPagesAdmin, DirectorAdmin, AccountSettings],
  templateUrl: './settings-page.html',
  styleUrls: ['./settings-page.css'],
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class SettingsPage implements LeaveGuarded {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly role = inject(AdminAccess).role;

  private readonly tab = viewChild(SETTINGS_TAB);
  private readonly param = toSignal(this.route.paramMap, { requireSync: true });
  private resolveLeave: ((ok: boolean) => void) | null = null;
  private pendingTab: SettingsTabKey | null = null;

  protected readonly tabs = computed(() => TABS.filter(t => t.roles.includes(this.role() ?? 'researcher')));
  protected readonly active = computed<TabDef>(() => {
    const key = this.param().get('onglet');
    return this.tabs().find(t => t.key === key) ?? this.tabs()[0];
  });
  protected readonly dirty = computed(() => this.tab()?.dirty() ?? false);
  protected readonly valid = computed(() => this.tab()?.valid() ?? true);
  protected readonly saving = signal(false);
  protected readonly confirming = signal(false);

  constructor() {
    effect(() => {
      const key = this.param().get('onglet');
      const active = this.active();
      if (key !== active.key) untracked(() => this.router.navigate(['/admin/parametres', active.key], { replaceUrl: true }));
    });
  }

  // ── Onglets ───────────────────────────────────────────────────────
  protected select(key: SettingsTabKey): void {
    if (key === this.active().key) return;
    if (this.dirty()) { this.pendingTab = key; this.confirming.set(true); return; }
    this.go(key);
  }

  private go(key: SettingsTabKey): void {
    this.router.navigate(['/admin/parametres', key]);
  }

  protected onTabKey(e: KeyboardEvent): void {
    const keys = this.tabs().map(t => t.key);
    const i = keys.indexOf(this.active().key);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: keys.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const key = keys[(next + keys.length) % keys.length];
    this.select(key);
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>(`#tab-${this.active().key}`)?.focus());
  }

  // ── Enregistrement ────────────────────────────────────────────────
  protected save(): void {
    const tab = this.tab();
    if (!tab || this.saving() || !tab.dirty()) return;
    if (!tab.valid()) {
      this.toast.error('Corrigez les champs signalés en rouge avant d’enregistrer.');
      this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    this.saving.set(true);
    tab.save().subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(this.active().key === 'compte' ? 'Votre compte a été mis à jour.' : 'Paramètres enregistrés.');
      },
      error: err => {
        this.saving.set(false);
        this.toast.error(httpErrorMessage(err, 'L’enregistrement a échoué. Vos modifications sont conservées : réessayez.'));
      },
    });
  }

  protected discard(): void {
    this.tab()?.reset();
  }

  // ── Quitter avec des modifications ────────────────────────────────
  /** Appelé par la garde de route : demande confirmation si l'onglet a des modifications. */
  canLeave(): boolean | Promise<boolean> {
    if (!this.dirty()) return true;
    this.confirming.set(true);
    return new Promise(resolve => (this.resolveLeave = resolve));
  }

  protected leave(ok: boolean): void {
    this.confirming.set(false);
    if (ok) this.tab()?.reset();
    if (this.resolveLeave) {
      this.resolveLeave(ok);
      this.resolveLeave = null;
    } else if (ok && this.pendingTab) {
      this.go(this.pendingTab);
    }
    this.pendingTab = null;
  }

  protected onBeforeUnload(e: BeforeUnloadEvent): void {
    if (this.dirty()) e.preventDefault();
  }
}

