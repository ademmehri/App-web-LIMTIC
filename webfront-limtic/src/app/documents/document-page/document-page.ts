import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { PublicDocument, PublicDocumentsService, SimilarHit, splitList } from '../public-documents.service';

type State = { status: 'loading' } | { status: 'missing' } | { status: 'error' } | { status: 'ok'; doc: PublicDocument };

const LANGUES: Record<string, string> = { FR: 'Français', EN: 'Anglais' };

/**
 * Fiche publique d'un document (/documents/{id}) : métadonnées, résumés, mots-clés, documents proches.
 * Téléchargement proposé seulement pour un document entièrement public ; sinon, résumé seul.
 */
@Component({
  selector: 'app-document-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter],
  template: `
    <app-navbar />
    <main class="page" id="contenu">
      @switch (state().status) {
        @case ('loading') { <p class="status" role="status">Chargement du document…</p> }
        @case ('missing') {
          <header class="head">
            <h1 class="head__title">Document introuvable</h1>
            <p class="head__lead">Ce document n’existe pas ou n’est pas public. <a routerLink="/documents">Rechercher un document</a></p>
          </header>
        }
        @case ('error') { <p class="status" role="alert">Le document n’a pas pu être chargé. Réessayez dans un instant.</p> }
        @case ('ok') {
          @let d = doc()!;
          <header class="head">
            <nav class="crumbs" aria-label="Fil d’Ariane">
              <ol><li><a routerLink="/home">Accueil</a></li><li><a routerLink="/documents">Documents</a></li><li><span aria-current="page">Fiche</span></li></ol>
            </nav>
            <h1 class="head__title">{{ d.titre }}</h1>
            <p class="head__lead">{{ d.auteurs || 'Auteurs non renseignés' }}@if (d.annee) { · {{ d.annee }} }</p>
            <div class="actions">
              @if (d.telechargeable) {
                <a class="btn" [href]="downloadUrl(d.id)" download>Télécharger le PDF</a>
              } @else {
                <p class="note">Seul le résumé de ce document est public.</p>
              }
              @if (d.publicationId) { <a class="btn btn--ghost" [routerLink]="['/publications', d.publicationId]">Voir la publication</a> }
            </div>
          </header>

          <section class="block" aria-labelledby="doc-infos">
            <h2 class="block__title" id="doc-infos">Informations</h2>
            <dl class="facts">
              @if (d.annee) { <dt>Année</dt><dd>{{ d.annee }}</dd> }
              @if (langue(d)) { <dt>Langue</dt><dd>{{ langue(d) }}</dd> }
              @if (d.doi) { <dt>DOI</dt><dd><a [href]="'https://doi.org/' + d.doi" target="_blank" rel="noopener">{{ d.doi }}<span class="visually-hidden"> (nouvel onglet)</span></a></dd> }
            </dl>
          </section>

          @if (d.resumeFr) {
            <section class="block" aria-labelledby="doc-resume-fr">
              <h2 class="block__title" id="doc-resume-fr">Résumé</h2>
              <p class="abstract" lang="fr">{{ d.resumeFr }}</p>
            </section>
          }
          @if (d.resumeEn) {
            <section class="block" aria-labelledby="doc-resume-en">
              <h2 class="block__title" id="doc-resume-en">Abstract</h2>
              <p class="abstract" lang="en">{{ d.resumeEn }}</p>
            </section>
          }
          @if (keywords().length) {
            <section class="block" aria-labelledby="doc-kw">
              <h2 class="block__title" id="doc-kw">Mots-clés</h2>
              <ul class="chips">
                @for (k of keywords(); track k) { <li><a class="chip" routerLink="/documents" [queryParams]="{ q: k }">{{ k }}</a></li> }
              </ul>
            </section>
          }
          @if (similar().length) {
            <section class="block" aria-labelledby="doc-similar">
              <h2 class="block__title" id="doc-similar">Documents proches</h2>
              <ul class="hits">
                @for (s of similar(); track s.id) {
                  <li class="hit"><h3 class="hit__title"><a [routerLink]="['/documents', s.id]">{{ s.titre }}</a></h3>
                    @if (s.annee) { <p class="hit__meta">{{ s.annee }}</p> }</li>
                }
              </ul>
            </section>
          }
        }
      }
    </main>
    <app-site-footer />
  `,
  styleUrl: '../documents-public.css',
})
export class DocumentPage {
  private readonly api = inject(PublicDocumentsService);
  private readonly title = inject(Title);
  private readonly id$ = inject(ActivatedRoute).paramMap.pipe(map(p => Number(p.get('id'))));

  protected readonly state = toSignal(this.id$.pipe(
    switchMap(id => !Number.isInteger(id) || id <= 0
      ? of<State>({ status: 'missing' })
      : this.api.get(id).pipe(
          map((doc): State => { this.title.setTitle(`${doc.titre} · LIMTIC`); return { status: 'ok', doc }; }),
          catchError(err => of<State>({ status: err?.status === 404 ? 'missing' : 'error' })),
          startWith<State>({ status: 'loading' }))),
  ), { initialValue: { status: 'loading' } as State });

  protected readonly doc = computed(() => { const s = this.state(); return s.status === 'ok' ? s.doc : null; });
  protected readonly keywords = computed(() => splitList(this.doc()?.motsCles ?? null));
  protected readonly similar = toSignal(this.id$.pipe(
    switchMap(id => (id > 0 ? this.api.similar(id).pipe(catchError(() => of([] as SimilarHit[]))) : of([] as SimilarHit[]))),
  ), { initialValue: [] as SimilarHit[] });

  protected langue(d: PublicDocument): string | null {
    return d.langue ? LANGUES[d.langue] ?? null : null;
  }

  protected downloadUrl(id: number): string {
    return this.api.downloadUrl(id);
  }
}
