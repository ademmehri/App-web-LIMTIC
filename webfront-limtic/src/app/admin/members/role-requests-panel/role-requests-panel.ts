import { ChangeDetectionStrategy, Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { GRADE_LABEL, RoleRequest, RoleRequestService } from '../../../services/role-request.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { Avatar } from '../../ui/avatar/avatar';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { frDate } from '../format';

/**
 * Demandes de rôle chercheur en attente, en tête de la page Comptes. Accepter : rôle Chercheur et fiche
 * chercheur en brouillon ; refuser : motif obligatoire, montré au demandeur.
 */
@Component({
  selector: 'app-role-requests-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, ConfirmDialog],
  template: `
    @if (list(); as l) {
      @if (l.length) {
        <section class="rq" aria-labelledby="rq-title">
          <header class="rq__head">
            <h2 id="rq-title" class="rq__title"><app-icon name="users" [size]="18" /> Demandes de rôle chercheur</h2>
            <span class="rq__count">{{ l.length }} en attente</span>
          </header>
          <ul class="rq__list" role="list">
            @for (r of l; track r.id) {
              <li class="rq-item">
                <app-avatar [name]="r.prenom + ' ' + r.nom" [size]="40" />
                <div class="rq-item__body">
                  <p class="rq-item__who"><strong>{{ r.prenom }} {{ r.nom }}</strong> <span class="bo-muted">{{ r.email }}</span></p>
                  <p class="rq-item__meta">{{ grade(r) }} · {{ r.institution }} · {{ r.telephone }}</p>
                  <p class="rq-item__meta">Axes : {{ axes(r) }} · demandé le {{ date(r.dateDemande) }}</p>
                  @if (r.message) { <p class="rq-item__msg">{{ r.message }}</p> }
                  @if (refusing() === r.id) {
                    <div class="rq-item__refuse">
                      <label [for]="'rq-motif-' + r.id">Motif du refus (montré au demandeur)<span class="bo-req">*</span></label>
                      <textarea [id]="'rq-motif-' + r.id" rows="2" maxlength="500" [value]="motif()" (input)="motif.set($any($event.target).value)"></textarea>
                      <div class="rq-item__actions">
                        <button type="button" class="bo-btn bo-btn--sm bo-btn--danger" [disabled]="busy() || !motif().trim()" (click)="refuse(r)">Confirmer le refus</button>
                        <button type="button" class="bo-btn bo-btn--sm bo-btn--ghost" (click)="refusing.set(null)">Annuler</button>
                      </div>
                    </div>
                  } @else {
                    <div class="rq-item__actions">
                      <button type="button" class="bo-btn bo-btn--sm bo-btn--primary" [disabled]="busy()" (click)="toAccept.set(r)">
                        <app-icon name="check" [size]="14" /> Accepter
                      </button>
                      <button type="button" class="bo-btn bo-btn--sm" [disabled]="busy()" (click)="refusing.set(r.id); motif.set('')">Refuser</button>
                    </div>
                  }
                </div>
              </li>
            }
          </ul>
        </section>
      }
    } @else if (error()) {
      <p class="bo-note" role="alert">Les demandes de rôle chercheur n’ont pas pu être chargées.
        <button type="button" class="bo-btn bo-btn--sm bo-btn--ghost" (click)="load()">Réessayer</button></p>
    }

    @if (toAccept(); as r) {
      <app-confirm-dialog heading="Accepter cette demande ?" tone="primary" icon="check" confirmLabel="Accepter" [busy]="busy()"
                          [message]="r.prenom + ' ' + r.nom + ' devient chercheur. Sa fiche est créée en brouillon : vous la complétez puis la validez dans Membres, Chercheurs.'"
                          (confirm)="accept(r)" (cancel)="toAccept.set(null)" />
    }
  `,
  styles: `
    .rq { display: grid; gap: 12px; margin-bottom: 20px; padding: 16px 18px; border: 1px solid #F1D9A6; border-radius: 14px; background: #FFF9EC; }
    .rq__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
    .rq__title { display: inline-flex; align-items: center; gap: 8px; margin: 0; font-size: 15px; font-weight: 700; }
    .rq__count { padding: 2px 10px; border-radius: 999px; background: var(--limtic-white); color: #8A5A00; font-size: 12.5px; font-weight: 650; }
    .rq__list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
    .rq-item { display: flex; gap: 12px; padding: 12px 14px; border-radius: 12px; background: var(--limtic-white); }
    .rq-item__body { display: grid; flex: 1; gap: 4px; min-width: 0; }
    .rq-item__who, .rq-item__meta, .rq-item__msg { margin: 0; overflow-wrap: anywhere; }
    .rq-item__meta { color: var(--limtic-text-muted); font-size: 13px; }
    .rq-item__msg { padding: 8px 10px; border-left: 3px solid var(--limtic-border, #E3E8E6); font-size: 13.5px; white-space: pre-line; }
    .rq-item__actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
    .rq-item__refuse { display: grid; gap: 6px; margin-top: 4px; }
    .rq-item__refuse label { font-size: 13px; font-weight: 600; }
    .rq-item__refuse textarea { width: 100%; min-width: 0; padding: 8px 10px; border: 1px solid var(--limtic-border, #D9E0DE); border-radius: 8px; font: inherit; font-size: 13.5px; resize: vertical; }
  `,
})
export class RoleRequestsPanel {
  private readonly service = inject(RoleRequestService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  /** Un compte a changé de rôle : la liste des comptes doit être rechargée. */
  readonly changed = output<void>();

  protected readonly list = signal<RoleRequest[] | null>(null);
  protected readonly error = signal(false);
  protected readonly busy = signal(false);
  protected readonly toAccept = signal<RoleRequest | null>(null);
  protected readonly refusing = signal<number | null>(null);
  protected readonly motif = signal('');

  constructor() {
    this.load();
  }

  protected load(): void {
    this.error.set(false);
    this.service.pending().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: l => this.list.set(l),
      error: () => { this.list.set(null); this.error.set(true); },
    });
  }

  protected grade(r: RoleRequest): string {
    return GRADE_LABEL[r.grade] ?? r.grade;
  }

  protected axes(r: RoleRequest): string {
    return r.axes.map(a => a.nom).join(', ') || '—';
  }

  protected date(iso: string): string {
    return frDate(iso);
  }

  protected accept(r: RoleRequest): void {
    this.busy.set(true);
    this.service.accept(r.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toAccept.set(null);
        this.remove(r);
        this.toast.success(`${r.prenom} ${r.nom} est maintenant chercheur. Complétez puis validez sa fiche dans Membres, Chercheurs.`);
        this.changed.emit();
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’acceptation a échoué.')); },
    });
  }

  protected refuse(r: RoleRequest): void {
    const motif = this.motif().trim();
    if (!motif) return;
    this.busy.set(true);
    this.service.refuse(r.id, motif).subscribe({
      next: () => {
        this.busy.set(false);
        this.refusing.set(null);
        this.remove(r);
        this.toast.success('Demande refusée : le motif est affiché au demandeur.');
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'Le refus a échoué.')); },
    });
  }

  private remove(r: RoleRequest): void {
    this.list.update(l => (l ?? []).filter(x => x.id !== r.id));
  }
}
