import {
  ChangeDetectorRef, Component, ElementRef, PLATFORM_ID, ViewChild, inject,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AssistantAnswer, IaAssistant } from '../services/ia-assistant.service';
import { httpErrorMessage } from '../shared/toast/toast.service';

interface ChatMessage {
  role: 'user' | 'bot';
  text: string;
  time: string;
  streaming?: boolean;
  sources?: AssistantAnswer['sources'];
}

/**
 * Bulle « LimticAI » de la page d'accueil. Elle s'appuie sur l'assistant public (IaAssistant.askStream :
 * réponse affichée au fil de l'eau, repli sur la réponse d'un bloc si la diffusion échoue) :
 * réponses tirées des seules publications et documents publics du laboratoire, sources numérotées,
 * « je n'ai pas trouvé » plutôt qu'une invention. Un modèle généraliste ne parle plus au nom du LIMTIC.
 */
@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './chatbot.html',
  styleUrl: './chatbot.css',
})
export class Chatbot {
  private readonly ia = inject(IaAssistant);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  @ViewChild('messagesBox') private messagesBox?: ElementRef<HTMLElement>;

  chatOpen  = false;
  messages: ChatMessage[] = [];
  inputText = '';
  isTyping  = false;

  suggestions = [
    'Quels travaux mène le laboratoire en apprentissage profond ?',
    'Publications sur la détection d\'intrusions',
    'Que fait le LIMTIC en traitement du langage ?',
    'Travaux du laboratoire en vision par ordinateur',
  ];

  private readonly suggestionPool = [
    'Quels travaux mène le laboratoire en apprentissage profond ?',
    'Publications sur la détection d\'intrusions',
    'Que fait le LIMTIC en traitement du langage ?',
    'Travaux du laboratoire en vision par ordinateur',
    'Recherches du laboratoire en cybersécurité',
    'Publications récentes sur les réseaux industriels',
    'Travaux sur l\'apprentissage fédéré',
    'Recherches en santé numérique',
  ];

  toggleChat(): void {
    this.chatOpen = !this.chatOpen;
    if (this.chatOpen && this.messages.length === 0) {
      setTimeout(() => {
        this.addBotMessage(
          'Bonjour ! Je suis <strong>LimticAI</strong>. Je réponds à partir des publications et des documents publics ' +
          'du LIMTIC, en citant mes sources. Si l’information n’y est pas, je vous le dis.',
        );
      }, 400);
    }
    this.cdr.markForCheck();
  }

  sendMessage(): void {
    const text = this.inputText.trim();
    if (!text || this.isTyping) return;

    this.messages.push({ role: 'user', text, time: this.now() });
    this.inputText = '';
    this.isTyping  = true;

    const botMsg: ChatMessage = { role: 'bot', text: '', time: this.now(), streaming: true };
    this.messages.push(botMsg);
    this.scrollBottom();
    this.cdr.markForCheck();

    this.ia.askStream(text).subscribe({
      next: e => {
        if (e.answer) {
          this.finish(botMsg, e.answer.reponse, e.answer.sources);
          return;
        }
        botMsg.text += e.text;
        this.scrollBottom();
        this.cdr.markForCheck();
      },
      error: err => this.finish(botMsg, httpErrorMessage(err, 'L’assistant n’a pas pu répondre. Réessayez dans un instant.'), []),
    });
  }

  sendSuggestion(s: string): void { this.inputText = s; this.sendMessage(); }

  refreshSuggestions(): void {
    this.suggestions = [...this.suggestionPool].sort(() => Math.random() - 0.5).slice(0, 4);
    this.cdr.markForCheck();
  }

  /** Les échanges ne sont pas conservés côté serveur : vider la conversation suffit. */
  resetChat(): void {
    this.messages = [];
    this.cdr.markForCheck();
  }

  private finish(botMsg: ChatMessage, text: string, sources: AssistantAnswer['sources']): void {
    botMsg.text      = text;
    botMsg.sources   = sources;
    botMsg.streaming = false;
    this.isTyping    = false;
    this.scrollBottom();
    this.cdr.markForCheck();
  }

  private addBotMessage(text: string): void {
    this.messages.push({ role: 'bot', text, time: this.now() });
    this.scrollBottom();
    this.cdr.markForCheck();
  }

  private now(): string {
    return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  private scrollBottom(): void {
    if (!this.isBrowser) return;
    setTimeout(() => {
      const el = this.messagesBox?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 30);
  }

  /** Convertit le Markdown basique en HTML (le rendu passe par le sanitizer Angular). */
  formatBotMessage(text: string): string {
    if (!text) return '';
    const html = text
      .replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>')
      .replace(/^[\*\-]\s+(.+)$/gm, '<li class="bullet">$1</li>')
      .replace(/((?:<li>.*<\/li>\n?)+)/gs, match => {
        const tag = match.includes('class="bullet"') ? 'ul' : 'ol';
        return `<${tag} class="chat-list">${match}</${tag}>`;
      })
      .replace(/\*\*(.*?)\*\*/g, '<strong class="chat-section-title">$1</strong>')
      .replace(/([A-Z]\d?\s*=\s*[^\n<]+)/g, '<code class="chat-formula">$1</code>')
      .replace(/\n{2,}/g, '\n')
      .replace(/\n/g, '<br>');
    return `<div class="chat-formatted">${html}</div>`;
  }
}
