import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, catchError, forkJoin, of } from 'rxjs';

import { Compte, ROLE_LABEL, Role } from '../../../models/compte.model';
import { AdminService } from '../../../services/admin-service';
import { AuthService } from '../../../services/auth-service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../ui/data-table/data-table';
import { DtAction, DtActionEvent, DtColumn, DtFilter, DtPrimary, DtStat } from '../../ui/data-table/data-table.types';
import { DtCell } from '../../ui/data-table/dt-cell.directive';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { StatusPill } from '../../ui/status-pill/status-pill';
import { frDate, fullName, plural } from '../format';
import { RoleRequestsPanel } from '../role-requests-panel/role-requests-panel';

interface AccountForm {
  nom: string;
  prenom: string;
  email: string;
  motDePasse: string;
  role: Role;
  actif: boolean;
}

/**
 * « Directeur » ne s'attribue qu'à un compte existant : celui lié à la fiche marquée directeur (Paramètres → Direction).
 * Le back vérifie la règle et explique un refus.
 */
const ROLES: Role[] = ['ROLE_DIRECTEUR', 'ROLE_ADMIN', 'ROLE_MODERATEUR', 'ROLE_UTILISATEUR'];
const CREATION_ROLES: Role[] = ROLES.filter(r => r !== 'ROLE_DIRECTEUR');
const blank = (): AccountForm => ({ nom: '', prenom: '', email: '', motDePasse: '', role: 'ROLE_MODERATEUR', actif: true });

/**
 * Comptes d'accès. Rôle et activation : PATCH /api/admin/comptes/{id}/role|activer.
 * Nom, prénom et e-mail restent en lecture seule tant que PUT /api/admin/comptes/{id} n'existe pas.
 */
@Component({
  selector: 'app-accounts-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DataTable, DtCell, Avatar, StatusPill, SidePanel, ConfirmDialog, Icon, RoleRequestsPanel],
  templateUrl: './accounts-admin.html',
})
export class AccountsAdmin {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly myEmail = inject(AuthService).user()?.email?.toLowerCase() ?? '';

  protected readonly roles = ROLES;
  protected readonly creationRoles = CREATION_ROLES;
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly rows = signal<Compte[] | null>(null);
  protected readonly error = signal(false);
  protected readonly busy = signal(false);
  protected readonly panel = signal<{ item: Compte | null } | null>(null);
  protected readonly toDelete = signal<Compte | null>(null);
  protected readonly submitted = signal(false);
  protected f: AccountForm = blank();
  private initial = JSON.stringify(blank());
  protected readonly dirty = signal(false);

  protected readonly columns: DtColumn<Compte>[] = [
    { key: 'nom', label: 'Titulaire', primary: true, hideable: false, width: 'lg', value: c => fullName(c) || c.email },
    { key: 'email', label: 'E-mail', value: c => c.email },
    { key: 'role', label: 'Rôle', width: 'sm', value: c => ROLE_LABEL[c.role] },
    { key: 'etat', label: 'État', width: 'sm', value: c => (c.actif ? 'Actif' : 'Désactivé') },
    { key: 'creation', label: 'Créé le', width: 'sm', value: c => frDate(c.dateCreation) },
  ];

  protected readonly filters: DtFilter<Compte>[] = [
    { key: 'role', label: 'Rôle', options: ROLES.map(r => ({ value: r, label: ROLE_LABEL[r] })), match: (c, v) => c.role === v },
    { key: 'etat', label: 'État', options: [{ value: 'actif', label: 'Actifs' }, { value: 'inactif', label: 'Désactivés' }], match: (c, v) => c.actif === (v === 'actif') },
  ];

  protected readonly stats = computed<DtStat[]>(() => {
    const rows = this.rows();
    const n = (f: (c: Compte) => boolean) => (rows ? rows.filter(f).length : undefined);
    return [
      { label: 'Comptes', icon: 'idCard', value: rows?.length, apply: {} },
      { label: 'Administrateurs', icon: 'shield', value: n(c => c.role === 'ROLE_ADMIN'), apply: { filters: { role: 'ROLE_ADMIN' } } },
      { label: 'Chercheurs', icon: 'users', value: n(c => c.role === 'ROLE_MODERATEUR'), apply: { filters: { role: 'ROLE_MODERATEUR' } } },
      { label: 'Désactivés', icon: 'alert', value: n(c => !c.actif), apply: { filters: { etat: 'inactif' } } },
    ];
  });

  protected readonly primary = (c: Compte): DtPrimary | null =>
    !c.actif ? { key: 'toggle', label: 'Réactiver', emphasis: true } : { key: 'edit', label: 'Modifier' };
  protected readonly actions: DtAction<Compte>[] = [
    { key: 'edit', label: 'Modifier', icon: 'edit' },
    { key: 'toggle', label: 'Désactiver', icon: 'eyeOff', when: c => c.actif && !this.isMe(c) },
    { key: 'delete', label: 'Supprimer', icon: 'trash', danger: true, when: c => !this.isMe(c) },
  ];
  protected readonly key = (c: Compte) => c.id;
  protected readonly label = (c: Compte) => fullName(c) || c.email;
  protected readonly roleName = (c: Compte) => ROLE_LABEL[c.role];

  constructor() {
    this.load();
  }

  protected isMe(c: Compte): boolean {
    return c.email.toLowerCase() === this.myEmail;
  }

  protected load(): void {
    this.rows.set(null);
    this.error.set(false);
    this.admin.getComptes().subscribe({
      next: list => this.rows.set(list),
      error: () => { this.rows.set([]); this.error.set(true); },
    });
  }

  protected onAction(e: DtActionEvent<Compte>): void {
    if (e.key === 'edit') this.open(e.row);
    else if (e.key === 'toggle') this.setActive(e.row, !e.row.actif);
    else if (e.key === 'delete') this.toDelete.set(e.row);
  }

  protected open(item: Compte | null): void {
    this.f = item ? { nom: item.nom, prenom: item.prenom, email: item.email, motDePasse: '', role: item.role, actif: item.actif } : blank();
    this.initial = JSON.stringify(this.f);
    this.dirty.set(false);
    this.submitted.set(false);
    this.panel.set({ item });
  }

  protected changed(): void {
    this.dirty.set(JSON.stringify(this.f) !== this.initial);
  }

  protected errors(): Partial<Record<keyof AccountForm, string>> {
    if (this.panel()?.item) return {};
    const e: Partial<Record<keyof AccountForm, string>> = {};
    if (!this.f.prenom.trim()) e.prenom = 'Indiquez le prénom.';
    if (!this.f.nom.trim()) e.nom = 'Indiquez le nom.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.f.email)) e.email = 'Indiquez une adresse e-mail valide.';
    if (this.f.motDePasse.length < 8) e.motDePasse = '8 caractères minimum.';
    return e;
  }

  protected save(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    if (Object.keys(this.errors()).length) return;
    const item = this.panel()?.item;
    this.busy.set(true);
    if (!item) {
      const { nom, prenom, email, motDePasse, role } = this.f;
      this.admin.createCompte({ nom: nom.trim(), prenom: prenom.trim(), email: email.trim(), motDePasse, role, motDePasseProvisoire: true }).subscribe({
        next: () => this.done(`Compte de ${fullName(this.f)} créé.`),
        error: err => this.fail(err, 'La création du compte a échoué.'),
      });
      return;
    }
    const calls: Observable<unknown>[] = [];
    if (this.f.role !== item.role) calls.push(this.admin.changerRoleCompte(item.id, this.f.role));
    if (this.f.actif !== item.actif) calls.push(this.admin.activerCompte(item.id, this.f.actif));
    if (!calls.length) { this.busy.set(false); this.panel.set(null); return; }
    forkJoin(calls).subscribe({
      next: () => this.done(`Compte de ${this.label(item)} mis à jour.`),
      error: err => this.fail(err, 'La mise à jour du compte a échoué.'),
    });
  }

  private done(message: string): void {
    this.busy.set(false);
    this.dirty.set(false);
    this.panel.set(null);
    this.toast.success(message);
    this.load();
  }

  private fail(err: unknown, fallback: string): void {
    this.busy.set(false);
    this.toast.error(httpErrorMessage(err, fallback));
  }

  protected setActive(c: Compte, actif: boolean): void {
    this.admin.activerCompte(c.id, actif).subscribe({
      next: () => {
        this.rows.update(r => r?.map(x => (x.id === c.id ? { ...x, actif } : x)) ?? null);
        this.toast.success(`Compte ${actif ? 'réactivé' : 'désactivé'} : ${this.label(c)}.`, {
          label: 'Annuler',
          run: () => this.setActive({ ...c, actif }, !actif),
        });
      },
      error: err => this.toast.error(httpErrorMessage(err, 'Le changement d’état a échoué.')),
    });
  }

  protected confirmDelete(): void {
    const c = this.toDelete();
    if (!c) return;
    this.busy.set(true);
    this.admin.deleteCompte(c.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toDelete.set(null);
        this.rows.update(r => r?.filter(x => x.id !== c.id) ?? null);
        this.toast.success(`Compte supprimé : ${c.email}.`);
      },
      error: err => this.fail(err, 'La suppression a échoué.'),
    });
  }

  protected deleteMany(list: Compte[]): void {
    const targets = list.filter(c => !this.isMe(c));
    if (targets.length < list.length) this.toast.info('Votre propre compte a été exclu de la suppression.');
    if (!targets.length) return;
    forkJoin(targets.map(c => this.admin.deleteCompte(c.id).pipe(catchError(() => of('error' as const))))).subscribe(results => {
      const failed = results.filter(r => r === 'error').length;
      if (targets.length - failed) this.toast.success(`${plural(targets.length - failed, 'compte supprimé', 'comptes supprimés')}.`);
      if (failed) this.toast.error(`${plural(failed, 'suppression a échoué', 'suppressions ont échoué')}.`);
      this.load();
    });
  }
}
