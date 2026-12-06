import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { Expert, IaAssistant } from '../../services/ia-assistant.service';
import { Icon } from '../../shared/icon/icon';
import { httpErrorMessage } from '../../shared/toast/toast.service';
import { ResearcherAvatar } from '../researcher-avatar/researcher-avatar';

/**
 * « Qui travaille sur… ? » : chercheurs dont les publications publiées sont les plus proches
 * du sujet décrit (recherche par le sens), avec ces publications en justification.
 */
@Component({
  selector: 'app-expert-finder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ResearcherAvatar],
  template: `
    <section class="finder" aria-labelledby="finder-title">
      <form class="finder__form" role="search" (submit)="$event.preventDefault(); search(q.value)">
        <label id="finder-title" class="finder__label" for="finder-q">
          <app-icon name="sparkles" [size]="16" /> Trouver un expert
        </label>
        <div class="finder__row">
          <input #q id="finder-q" class="finder__input" type="search" maxlength="300" autocomplete="off"
                 placeholder="Décrivez un sujet : détection d’anomalies dans les réseaux, traitement de l’arabe…" />
          <button type="submit" class="finder__btn" [disabled]="busy()">
            @if (busy()) { Recherche… } @else { Chercher }
          </button>
        </div>
        <p class="finder__hint">Recherche par le sens dans les publications du laboratoire, sans besoin des mots exacts.</p>
      </form>

      <div aria-live="polite">
        @if (error(); as e) {
          <p class="finder__msg" role="alert">{{ e }}</p>
        } @else if (results(); as list) {
          @if (!list.length) {
            <p class="finder__msg">Aucun chercheur ne correspond clairement à ce sujet. Essayez une autre formulation.</p>
          } @else {
            <ul class="finder__list" role="list">
              @for (e of list; track e.chercheur.slug) {
                <li class="expert">
                  <app-researcher-avatar [prenom]="e.chercheur.prenom" [nom]="e.chercheur.nom" [photoUrl]="e.chercheur.photoUrl" [size]="44" />
                  <div class="expert__body">
                    <a class="expert__name" [routerLink]="['/chercheurs', e.chercheur.slug]">{{ e.chercheur.prenom }} {{ e.chercheur.nom }}</a>
                    @if (meta(e); as m) { <span class="expert__meta">{{ m }}</span> }
                    <ul class="expert__pubs" role="list" aria-label="Publications proches du sujet">
                      @for (p of e.publications; track p.id) {
                        <li><a [routerLink]="['/publications', p.id]">{{ p.titre }}</a>@if (p.annee) { <span> · {{ p.annee }}</span> }</li>
                      }
                    </ul>
                  </div>
                </li>
              }
            </ul>
          }
        }
      </div>
    </section>
  `,
  styles: `
    .finder { display: grid; gap: 14px; max-width: 760px; margin: 0 auto clamp(28px, 4vw, 40px); padding: 0 var(--page-x, 16px); }
    .finder__form { display: grid; gap: 8px; padding: 16px 18px; border: 1px solid var(--limtic-line, #E3E8E6); border-radius: 16px; background: var(--limtic-white); }
    .finder__label { display: inline-flex; align-items: center; gap: 8px; color: var(--limtic-text); font-size: .95rem; font-weight: 600; }
    .finder__row { display: flex; flex-wrap: wrap; gap: 8px; }
    .finder__input { flex: 1; min-width: 0; min-height: 44px; padding: 10px 14px; border: 1px solid var(--limtic-line, #D9E0DE); border-radius: 12px; font: inherit; }
    .finder__input:focus { outline: 2px solid var(--limtic-green-ink); outline-offset: 1px; }
    .finder__btn { min-height: 44px; padding: 0 18px; border: 0; border-radius: 12px; background: var(--limtic-dark); color: var(--limtic-white); font: inherit; font-weight: 600; cursor: pointer; }
    .finder__btn:disabled { opacity: .6; cursor: default; }
    .finder__hint, .finder__msg { margin: 0; color: var(--limtic-text-muted); font-size: .85rem; }
    .finder__list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
    .expert { display: flex; gap: 12px; padding: 14px 16px; border: 1px solid var(--limtic-line, #E3E8E6); border-radius: 14px; background: var(--limtic-white); }
    .expert__body { display: grid; flex: 1; gap: 2px; min-width: 0; }
    .expert__name { color: var(--limtic-text); font-weight: 600; text-decoration: none; }
    .expert__name:hover { color: var(--limtic-green-ink); text-decoration: underline; }
    .expert__meta { color: var(--limtic-text-muted); font-size: .85rem; }
    .expert__pubs { display: grid; gap: 2px; margin: 6px 0 0; padding-left: 18px; font-size: .88rem; }
    .expert__pubs a { color: var(--limtic-green-ink); overflow-wrap: anywhere; }
    .expert__pubs span { color: var(--limtic-text-muted); }
  `,
})
export class ExpertFinder {
  private readonly ia = inject(IaAssistant);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly busy = signal(false);
  protected readonly results = signal<Expert[] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected meta(e: Expert): string {
    return [e.chercheur.grade, e.chercheur.axes[0]?.nom].filter(Boolean).join(' · ');
  }

  protected search(raw: string): void {
    const q = raw.trim();
    if (!q || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.ia.experts(q).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.busy.set(false); this.results.set(list); },
      error: err => { this.busy.set(false); this.results.set(null); this.error.set(httpErrorMessage(err, 'La recherche d’experts a échoué.')); },
    });
  }
}
