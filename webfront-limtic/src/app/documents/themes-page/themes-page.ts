import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { DocumentTheme, PublicDocumentsService } from '../public-documents.service';

type State = { status: 'loading' } | { status: 'error' } | { status: 'ok'; themes: DocumentTheme[] };

/** Thématiques (/thematiques) : mots-clés des documents publics, du plus fréquent au moins fréquent. */
@Component({
  selector: 'app-themes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter],
  template: `
    <app-navbar />
    <main class="page" id="contenu">
      <header class="head">
        <nav class="crumbs" aria-label="Fil d’Ariane">
          <ol><li><a routerLink="/home">Accueil</a></li><li><a routerLink="/documents">Documents</a></li><li><span aria-current="page">Thématiques</span></li></ol>
        </nav>
        <h1 class="head__title">Thématiques</h1>
        <p class="head__lead">Les mots-clés des documents publics du laboratoire. Choisissez un thème pour voir les documents correspondants.</p>
      </header>
      @switch (state().status) {
        @case ('loading') { <p class="status" role="status">Chargement des thématiques…</p> }
        @case ('error') { <p class="status" role="alert">Les thématiques n’ont pas pu être chargées.</p> }
        @case ('ok') {
          <section class="block" aria-labelledby="themes-list">
            <h2 class="block__title" id="themes-list">{{ count() }} {{ count() > 1 ? 'thèmes' : 'thème' }}</h2>
            @if (count()) {
              <ul class="chips">
                @for (t of themes(); track t.theme) {
                  <li><a class="chip" routerLink="/documents" [queryParams]="{ q: t.theme }">{{ t.theme }}
                    <span class="chip__count">{{ t.effectif }} {{ t.effectif > 1 ? 'documents' : 'document' }}</span></a></li>
                }
              </ul>
            } @else {
              <p class="muted">Aucun document public pour l’instant.</p>
            }
          </section>
        }
      }
    </main>
    <app-site-footer />
  `,
  styleUrl: '../documents-public.css',
})
export class ThemesPage {
  protected readonly state = toSignal(inject(PublicDocumentsService).themes().pipe(
    map((themes): State => ({ status: 'ok', themes })),
    catchError(() => of<State>({ status: 'error' })),
    startWith<State>({ status: 'loading' }),
  ), { initialValue: { status: 'loading' } as State });

  protected readonly themes = computed(() => { const s = this.state(); return s.status === 'ok' ? s.themes : []; });
  protected readonly count = computed(() => this.themes().length);

  constructor() {
    inject(Title).setTitle('Thématiques · LIMTIC');
  }
}
