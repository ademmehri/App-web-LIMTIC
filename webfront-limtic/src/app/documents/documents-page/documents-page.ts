import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { DocumentSearch, DocumentTheme, PublicDocumentsService, excerptParts } from '../public-documents.service';

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; data: DocumentSearch };

const PAGE_SIZE = 10;

/**
 * Recherche dans les documents du laboratoire (/documents?q=&page=) : titre, mots-clés, résumés et, pour les
 * documents entièrement publics, texte intégral ; termes trouvés surlignés. Sans requête : thèmes principaux.
 */
@Component({
  selector: 'app-documents-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter],
  template: `
    <app-navbar />
    <main class="page" id="contenu">
      <header class="head">
        <nav class="crumbs" aria-label="Fil d’Ariane">
          <ol><li><a routerLink="/home">Accueil</a></li><li><span aria-current="page">Documents</span></li></ol>
        </nav>
        <h1 class="head__title">Documents du laboratoire</h1>
        <p class="head__lead">Articles, rapports et thèses déposés par le laboratoire. La recherche porte sur les titres, les mots-clés,
          les résumés et le texte des documents publics.</p>
        <form class="search" role="search" (submit)="submit($event, input.value)">
          <label class="visually-hidden" for="doc-q">Rechercher dans les documents</label>
          <input #input id="doc-q" type="search" name="q" [value]="q()" placeholder="Ex. : apprentissage profond, imagerie médicale…" autocomplete="off" />
          <button type="submit" class="btn">Rechercher</button>
        </form>
      </header>

      @switch (state().status) {
        @case ('loading') { <p class="status" role="status">Recherche en cours…</p> }
        @case ('error') { <p class="status" role="alert">La recherche n’a pas abouti. Réessayez dans un instant.</p> }
        @case ('ok') {
          @let d = result()!;
          <section class="block" aria-labelledby="doc-results">
            <h2 class="block__title" id="doc-results" aria-live="polite">
              {{ d.total === 0 ? 'Aucun document' : d.total + (d.total > 1 ? ' documents' : ' document') }} pour « {{ d.requete }} »
            </h2>
            @if (d.total === 0) {
              <p class="muted">Essayez d’autres mots, ou parcourez les <a routerLink="/thematiques">thématiques</a>.</p>
            } @else {
              <ol class="hits">
                @for (h of d.resultats; track h.documentId) {
                  <li class="hit">
                    <h3 class="hit__title"><a [routerLink]="['/documents', h.documentId]">{{ h.titre }}</a></h3>
                    <p class="hit__meta">
                      {{ h.auteurs || 'Auteurs non renseignés' }}@if (h.annee) { · {{ h.annee }} }@if (h.numeroPage) { · page {{ h.numeroPage }} }
                    </p>
                    @if (h.extrait) {
                      <p class="hit__excerpt">@for (part of parts(h.extrait); track $index) {@if (part.mark) {<mark>{{ part.text }}</mark>} @else {{{ part.text }}}}</p>
                    }
                  </li>
                }
              </ol>
              @if (pages() > 1) {
                <nav class="pager" aria-label="Pages de résultats">
                  <button type="button" class="btn btn--ghost" [disabled]="d.page === 0" (click)="go(d.page - 1)">Précédent</button>
                  <span class="muted">Page {{ d.page + 1 }} sur {{ pages() }}</span>
                  <button type="button" class="btn btn--ghost" [disabled]="d.page + 1 >= pages()" (click)="go(d.page + 1)">Suivant</button>
                </nav>
              }
            }
          </section>
        }
      }

      @if (themes().length) {
        <section class="block" aria-labelledby="doc-themes">
          <h2 class="block__title" id="doc-themes">Thèmes principaux</h2>
          <ul class="chips">
            @for (t of themes().slice(0, 12); track t.theme) {
              <li><a class="chip" routerLink="/documents" [queryParams]="{ q: t.theme }">{{ t.theme }} <span class="chip__count">{{ t.effectif }}</span></a></li>
            }
          </ul>
          <p class="block__more"><a routerLink="/thematiques">Toutes les thématiques</a></p>
        </section>
      }
    </main>
    <app-site-footer />
  `,
  styleUrl: '../documents-public.css',
})
export class DocumentsPage {
  private readonly api = inject(PublicDocumentsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly q = computed(() => (this.params().get('q') ?? '').trim());

  protected readonly state = toSignal(this.route.queryParamMap.pipe(
    map(p => ({ q: (p.get('q') ?? '').trim(), page: Math.max(0, Number(p.get('page')) || 0) })),
    switchMap(({ q, page }) => q
      ? this.api.search(q, page, PAGE_SIZE).pipe(
          map((data): State => ({ status: 'ok', data })),
          catchError(() => of<State>({ status: 'error' })),
          startWith<State>({ status: 'loading' }))
      : of<State>({ status: 'idle' })),
  ), { initialValue: { status: 'idle' } as State });

  protected readonly result = computed(() => { const s = this.state(); return s.status === 'ok' ? s.data : null; });
  protected readonly pages = computed(() => { const r = this.result(); return r ? Math.ceil(r.total / r.taille) : 0; });
  protected readonly themes = toSignal(this.api.themes().pipe(catchError(() => of([] as DocumentTheme[]))), { initialValue: [] as DocumentTheme[] });
  protected readonly parts = excerptParts;

  constructor() {
    inject(Title).setTitle('Documents · LIMTIC');
  }

  protected submit(e: Event, value: string): void {
    e.preventDefault();
    const q = value.trim();
    void this.router.navigate(['/documents'], { queryParams: { q: q || null, page: null } });
  }

  protected go(page: number): void {
    void this.router.navigate(['/documents'], { queryParams: { q: this.q(), page: page || null } });
  }
}
