import {
  ChangeDetectorRef, Component, ElementRef, PLATFORM_ID, ViewChild, inject,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth-service';

interface ChatMessage {
  role: 'user' | 'bot';
  text: string;
  time: string;
  streaming?: boolean;
}

/**
 * Assistant LimticAI (extrait de la page d'accueil, logique inchangée) :
 * streaming SSE via fetch, repli non-streaming, réinitialisation de session.
 */
@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chatbot.html',
  styleUrl: './chatbot.css',
})
export class Chatbot {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly api = `${environment.apiUrl}/chat`;

  @ViewChild('messagesBox') private messagesBox?: ElementRef<HTMLElement>;

  chatOpen  = false;
  messages: ChatMessage[] = [];
  inputText = '';
  isTyping  = false;
  sessionId = this.generateSessionId();

  suggestions = [
    'Trouver des publications en NLP',
    'Rechercher des chercheurs IA',
    'Expliquer les métriques F1 et BLEU',
    'Comment rédiger un état de l\'art ?',
  ];

  private readonly suggestionPool = [
    'Trouver des publications en NLP',
    'Expliquer la différence CNN vs Transformer',
    'Comment évaluer un modèle de classification ?',
    'Rédiger un abstract scientifique',
    'Publications en cybersécurité IA',
    'Métriques pour la génération de texte',
    'Différence entre fine-tuning et RAG',
    'Comment choisir un dataset d\'entraînement ?',
  ];

  toggleChat(): void {
    this.chatOpen = !this.chatOpen;
    if (this.chatOpen && this.messages.length === 0) {
      setTimeout(() => {
        this.addBotMessage(
          '👋 Bonjour ! Je suis <strong>LimticAI</strong>, votre assistant recherche scientifique.<br>' +
          'Je peux vous aider avec vos publications, méthodologies ou questions IA.',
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
    this.scrollBottom();

    const botMsg: ChatMessage = { role: 'bot', text: '', time: this.now(), streaming: true };
    this.messages.push(botMsg);
    this.scrollBottom();
    this.cdr.markForCheck();

    this.streamChat(text, botMsg);
  }

  sendSuggestion(s: string): void { this.inputText = s; this.sendMessage(); }

  refreshSuggestions(): void {
    this.suggestions = [...this.suggestionPool].sort(() => Math.random() - 0.5).slice(0, 4);
    this.cdr.markForCheck();
  }

  resetChat(): void {
    this.http.delete(`${this.api}/session/${this.sessionId}`).subscribe({ error: () => {} });
    this.messages  = [];
    this.sessionId = this.generateSessionId();
    this.cdr.markForCheck();
  }

  private async streamChat(userMessage: string, botMsg: ChatMessage): Promise<void> {
    try {
      const response = await fetch(`${this.api}/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.auth.getAccessToken() ?? ''}`,
        },
        body: JSON.stringify({ sessionId: this.sessionId, message: userMessage }),
      });

      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

      const reader  = response.body.getReader();
      const decoder = new TextDecoder('utf-8');

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        for (const line of chunk.split('\n')) {
          if (line.startsWith('data:')) {
            const token = line.slice(5);
            if (token === '[DONE]') break;
            botMsg.text += token;
            this.scrollBottom();
            this.cdr.markForCheck();
          }
        }
      }

      botMsg.streaming = false;
      this.isTyping    = false;
      this.cdr.markForCheck();
    } catch (err) {
      console.warn('Streaming failed, using fallback:', err);
      this.fallbackChat(userMessage, botMsg);
    }
  }

  private fallbackChat(userMessage: string, botMsg: ChatMessage): void {
    this.http.post<{ response: string }>(
      `${this.api}/message`,
      { sessionId: this.sessionId, message: userMessage },
    ).subscribe({
      next: res => {
        botMsg.text      = res.response;
        botMsg.streaming = false;
        this.isTyping    = false;
        this.cdr.markForCheck();
      },
      error: () => {
        botMsg.text      = '❌ Le service IA est temporairement indisponible. Veuillez réessayer.';
        botMsg.streaming = false;
        this.isTyping    = false;
        this.cdr.markForCheck();
      },
    });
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

  private generateSessionId(): string {
    return 'sess_' + Math.random().toString(36).slice(2, 11) + '_' + Date.now();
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
