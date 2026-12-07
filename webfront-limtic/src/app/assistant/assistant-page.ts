import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { Navbar } from '../navbar/navbar';
import { SiteFooter } from '../site-footer/site-footer';
import { AssistantAnswer, IaAssistant } from '../services/ia-assistant.service';
import { Icon } from '../shared/icon/icon';
import { httpErrorMessage } from '../shared/toast/toast.service';

/** `partial` : texte déjà diffusé, remplacé par `answer` (vérifiée, avec ses sources) à la fin. */
interface Turn { question: string; answer: AssistantAnswer | null; error: string | null; partial: string }

const EXAMPLES = [
  'Quels travaux le laboratoire mène-t-il sur la détection d’intrusions ?',
  'Le LIMTIC a-t-il publié sur le traitement automatique de l’arabe ?',
  'Quelles méthodes d’apprentissage profond sont utilisées en imagerie médicale ?',
];

/**
 * Assistant public (/assistant) : répond à partir des seules publications et documents publics du
 * laboratoire, avec ses sources numérotées. Les échanges ne sont pas conservés.
 */
@Component({
  selector: 'app-assistant-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter, Icon],
  template: `
    <app-navbar />
    <main class="page" id="contenu">
      <header class="head">
        <nav class="crumbs" aria-label="Fil d’Ariane">
          <ol><li><a routerLink="/home">Accueil</a></li><li><span aria-current="page">Assistant</span></li></ol>
        </nav>
        <h1 class="head__title">Interroger les travaux du laboratoire</h1>
        <p class="head__lead">Posez une question : l’assistant répond uniquement à partir des publications et des documents publics du LIMTIC,
          et indique ses sources. S’il ne trouve pas l’information, il vous le dit.</p>
        <form class="search" role="search" (submit)="$event.preventDefault(); ask(q.value)">
          <label class="visually-hidden" for="assistant-q">Votre question</label>
          <input #q id="assistant-q" type="search" maxlength="300" autocomplete="off" [disabled]="busy()"
                 placeholder="Ex. : sur quoi portent les travaux en sécurité des réseaux ?" />
          <button type="submit" class="btn" [disabled]="busy()">
            @if (busy()) { Recherche… } @else { <app-icon name="sparkles" [size]="16" /> Demander }
          </button>
        </form>
        <p class="hint">Réponses générées par une IA à partir des sources citées : vérifiez-les en ouvrant les sources.</p>
      </header>

      <section class="block" aria-label="Échanges" aria-live="polite">
        @if (!turns().length) {
          <p class="muted">Quelques exemples :</p>
          <ul class="chips">
            @for (e of examples; track e) { <li><button type="button" class="chip" [disabled]="busy()" (click)="ask(e)">{{ e }}</button></li> }
          </ul>
        }
        <ol class="turns">
          @for (t of turns(); track $index) {
            <li class="turn">
              <p class="turn__q">{{ t.question }}</p>
              @if (t.error) {
                <p class="turn__a turn__a--error" role="alert">{{ t.error }}</p>
              } @else if (t.answer; as a) {
                <p class="turn__a" [class.turn__a--none]="!a.trouve">{{ a.reponse }}</p>
                @if (a.sources.length) {
                  <p class="turn__label">Sources</p>
                  <ol class="sources">
                    @for (s of a.sources; track s.numero) {
                      <li>
                        <span class="sources__n">[{{ s.numero }}]</span>
                        <a [routerLink]="[s.type === 'PUBLICATION' ? '/publications' : '/documents', s.id]">{{ s.titre }}</a>
                        <span class="muted"> · {{ s.type === 'PUBLICATION' ? 'Publication' : 'Document' }}@if (s.page) {, page {{ s.page }}}</span>
                      </li>
                    }
                  </ol>
                }
              } @else if (t.partial) {
                <p class="turn__a">{{ t.partial }}<span class="turn__cursor" aria-hidden="true">▌</span></p>
              } @else {
                <p class="turn__a muted" role="status">Recherche dans les travaux du laboratoire…</p>
              }
            </li>
          }
        </ol>
      </section>
    </main>
    <app-site-footer />
  `,
  styleUrls: ['../documents/documents-public.css', './assistant-page.css'],
})
export class AssistantPage {
  private readonly ia = inject(IaAssistant);
  private readonly destroyRef = inject(DestroyRef);
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('q');

  protected readonly examples = EXAMPLES;
  protected readonly busy = signal(false);
  protected readonly turns = signal<Turn[]>([]);

  constructor() {
    inject(Title).setTitle('Assistant · LIMTIC');
  }

  protected ask(raw: string): void {
    const question = raw.trim();
    if (!question || this.busy()) return;
    this.busy.set(true);
    const index = this.turns().length;
    this.turns.update(t => [...t, { question, answer: null, error: null, partial: '' }]);
    const el = this.input()?.nativeElement;
    if (el) el.value = '';
    const done = (patch: Partial<Turn>) => {
      this.busy.set(false);
      this.turns.update(t => t.map((x, i) => (i === index ? { ...x, ...patch } : x)));
      queueMicrotask(() => this.input()?.nativeElement.focus());
    };
    this.ia.askStream(question).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: e => {
        if (e.answer) done({ answer: e.answer });
        else this.turns.update(t => t.map((x, i) => (i === index ? { ...x, partial: x.partial + e.text } : x)));
      },
      error: err => done({ error: httpErrorMessage(err, 'L’assistant n’a pas pu répondre. Réessayez dans un instant.') }),
    });
  }
}
