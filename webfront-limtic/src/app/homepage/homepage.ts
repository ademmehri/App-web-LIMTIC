import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Domaine } from '../models/domain.model';
import { AccueilService } from '../services/accueil-service';
import { News } from '../models/moderator.model';
import { PublicationRequest, PublicationResponse } from '../models/publication.model';
import { FooterComponent } from '../footer/footer';
import { PublicationService } from '../services/publication-service';
import { Navbar } from '../navbar/navbar';
import { HttpClient } from '@angular/common/http';

interface NavItem {
  label: string;
  link: string;
  active?: boolean;
  hasDropdown?: boolean;
}
export interface Publication {
  id: number;
  titre: string;
  resume: string;
  auteurNom?: string;
  auteurPrenom?: string;
  domaine?: string;          // nom du domaine
  datePublication?: string;  // ISO string
  motsCles?: string;         // "NLP, IA, Deep Learning"
  tempsLecture?: number;     // en minutes
  imageUrl?: string;         // optionnel si backend fournit une image
}

interface ChatMessage {
  role : 'user' | 'bot';
  text : string;
  time : string;
  streaming?: boolean; // true pendant que le bot écrit
}

const TYPE_IMAGES: Record<string, string> = {

  // NLP / Langage naturel — cerveau & données texte
  'ACTUALITY':
    'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=800&q=80&auto=format&fit=crop',

  // Cybersécurité / Annonce — réseau & sécurité
  'ANNOUNCEMENT':
    'https://images.unsplash.com/photo-1614064641938-3bbee52942c7?w=800&q=80&auto=format&fit=crop',

  // Default — laboratoire scientifique
  'default':
    'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?w=800&q=80&auto=format&fit=crop',
};

const TYPE_LABELS: Record<string, string> = {
  'ACTUALITY'   : 'Actualité',
  'ANNOUNCEMENT': 'Annonce',
};
const DOMAIN_PUB_IMAGES: string[] = [
  'https://picsum.photos/seed/nlp-pub/800/500',
  'https://picsum.photos/seed/vision-pub/800/500',
  'https://picsum.photos/seed/cyber-pub/800/500',
  'https://picsum.photos/seed/ml-pub/800/500',
  'https://picsum.photos/seed/data-pub/800/500',
  'https://picsum.photos/seed/robot-pub/800/500',
  'https://picsum.photos/seed/bio-pub/800/500',
];
@Component({
  selector: 'app-homepage',
  standalone: true,
  imports: [CommonModule, FormsModule,FooterComponent,Navbar],
  templateUrl: './homepage.html',
  styleUrl: './homepage.css',
})
export class Homepage implements OnInit, OnDestroy {

  
// ── Propriétés à ajouter dans la classe ──────────────────────

chatOpen   = false;
messages   : ChatMessage[] = [];
inputText  = '';
isTyping   = false;
sessionId  = this.generateSessionId(); // ID unique par onglet
 
suggestions = [
  'Trouver des publications en NLP',
  'Rechercher des chercheurs IA',
  'Expliquer les métriques F1 et BLEU',
  'Comment rédiger un état de l\'art ?',
];
  // ── News ─────────────────────────────────────────
  newsList      : News[]  = [];
  newsLoading   : boolean = false;
  newsError     : boolean = false;
  currentIndex  : number  = 0;
  autoPlayDuration: number = 4000;
  private autoPlayTimer: any;

  // ── UI ───────────────────────────────────────────
  menuOpen = false;

  // ── Domaines ─────────────────────────────────────
  domaines: Domaine[] = [];
  loading : boolean   = false;
  error   : boolean   = false;
publications: PublicationResponse[] = [];
pubLoading  : boolean = false;
pubError    : boolean = false;
  navItems: NavItem[] = [
    { label: 'Fonctionnalités', link: '#features'                   },
    { label: 'Témoignages',     link: '#testimonials'               },
    { label: 'Tarifs',          link: '#pricing'                    },
    { label: 'Produits',        link: '#products',  hasDropdown: true },
    { label: 'Ressources',      link: '#resources', hasDropdown: true },
  ];

  partners: string[] = ['ENIT', 'INSAT', 'Univ. Tunis', 'ISET', 'CNUDST'];
  searchQuery: string = '';

  constructor(private accueilService: AccueilService,private pub:PublicationService,private cdr: ChangeDetectorRef, private http: HttpClient) {}

  ngOnInit(): void {
    this.loadDomaines();
    this.loadNews();
    console.log(this.newsList)
   // this.startAutoPlay();
  this.loadPublications();
  }

  ngOnDestroy(): void {
    clearInterval(this.autoPlayTimer);
  }

  // ── Domaines ─────────────────────────────────────
  loadDomaines(): void {
    this.loading = true;
    this.error   = false;
    this.accueilService.getDomaines().subscribe({
      next : (data) => { this.domaines = data; this.loading = false; },
      error: (err)  => { console.error('Erreur domaines:', err); this.error = true; this.loading = false; }
    });
  }

  onDomaineClick(domaine: Domaine): void {
    console.log('Domaine sélectionné :', domaine);
  }

  // ── News ─────────────────────────────────────────
  loadNews(): void {
    this.newsLoading = true;
    this.newsError   = false;

    this.accueilService.getNews().subscribe({
    next : (data) => { 
      console.log("news")
      console.log(data)
      this.newsList = data.filter(n => n.published);  this.currentIndex = 0;  this.newsLoading = false;   this.cdr.detectChanges();   this.startAutoPlay();   
         },
    error: (err)  => { this.newsError = true; this.newsLoading = false;   this.cdr.detectChanges();    }
  });

  }

  // ── Carousel ─────────────────────────────────────
  get currentNews(): News | null {
    return this.newsList[this.currentIndex] ?? null;
  }

  goToNews(index: number): void {
    this.currentIndex = index;
    this.resetAutoPlay();
  }

  nextNews(): void {
    if (this.currentIndex < this.newsList.length - 1) {
      this.currentIndex++;
      this.resetAutoPlay();
    }
  }

  prevNews(): void {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.resetAutoPlay();
    }
  }

private startAutoPlay(): void {
  clearInterval(this.autoPlayTimer); // évite les doublons
  if (this.newsList.length === 0) return; // ✅ garde-fou

  this.autoPlayTimer = setInterval(() => {
    this.currentIndex = (this.currentIndex + 1) % this.newsList.length;
    this.cdr.detectChanges(); // ✅ forcer le re-rendu à chaque tick
  }, this.autoPlayDuration);
}

  private resetAutoPlay(): void {
    clearInterval(this.autoPlayTimer);
    this.startAutoPlay();
  }

  // ── Helpers ──────────────────────────────────────
  getDomainImage(type: string): string {
    return TYPE_IMAGES[type] ?? TYPE_IMAGES['default'];
  }

  getTypeLabel(type: string): string {
    return TYPE_LABELS[type] ?? type;
  }

  getExcerpt(content: string, max = 120): string {
    if (!content) return '';
    return content.length > max ? content.slice(0, max) + '…' : content;
  }

  getInitials(prenom?: string, nom?: string): string {
    const p = prenom?.[0] ?? '';
    const n = nom?.[0] ?? '';
    return (p + n).toUpperCase() || '?';
  }
  getInitialV2(fullName?: string): string {

  if (!fullName?.trim()) {
    return '?';
  }

  const parts = fullName.trim().split(' ');

  // 1 seul mot
  if (parts.length === 1) {
    return parts[0][0].toUpperCase();
  }

  // prénom + nom
  return (
    parts[0][0] + parts[1][0]
  ).toUpperCase();
}

  // ── Nav ──────────────────────────────────────────
  toggleMenu(): void { this.menuOpen = !this.menuOpen; }
  closeMenu() : void { this.menuOpen = false; }

  onSearch(): void {
    if (this.searchQuery.trim()) {
      console.log('Recherche :', this.searchQuery);
    }
  }
 loadPublications(): void {
  this.pubLoading = true;
  this.pubError   = false;
 
  this.pub.listerPubliees().subscribe({
    next: (data) => { 
      this.publications = data;
      console.log(this.publications)
      this.pubLoading = false;   // ✅ ici, DANS le subscribe
      this.cdr.detectChanges();  // ✅ force le re-rendu
    },
    error: (err) => { 
         console.error('❌ erreur publication:', err);
      this.pubError   = true; 
      this.pubLoading = false;   // ✅ déjà correct
      this.cdr.detectChanges();
    }
  });
  // ❌ supprimer this.pubLoading = false; d'ici
}
 
getPublicationImage(index: number): string {
  return DOMAIN_PUB_IMAGES[index % DOMAIN_PUB_IMAGES.length];
}
 
getTimeAgo(dateStr?: string): string {
  if (!dateStr) return '';
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60)    return `il y a ${diff}s`;
  if (diff < 3600)  return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)}h`;
  return `il y a ${Math.floor(diff / 86400)}j`;
}

 
// ── Générer un sessionId unique ───────────────────────────────
private generateSessionId(): string {
  return 'sess_' + Math.random().toString(36).slice(2, 11) + '_' + Date.now();
}
 
// ── Ouvrir / fermer le chat ───────────────────────────────────
toggleChat(): void {
  this.chatOpen = !this.chatOpen;
  if (this.chatOpen && this.messages.length === 0) {
    setTimeout(() => {
      this.addBotMessage(
        '👋 Bonjour ! Je suis <strong>LimticAI</strong>, votre assistant recherche scientifique.<br>' +
        'Je peux vous aider avec vos publications, méthodologies ou questions IA.'
      );
    }, 400);
  }
  this.cdr.markForCheck();
}
 
// ── Envoyer un message ────────────────────────────────────────
sendMessage(): void {
  const text = this.inputText.trim();
  if (!text || this.isTyping) return;
 
  this.messages.push({ role: 'user', text, time: this.now() });
  this.inputText = '';
  this.isTyping  = true;
  this.scrollBottom();
  this.cdr.markForCheck();
 
  // Créer la bulle bot vide (sera remplie token par token)
  const botMsg: ChatMessage = { role: 'bot', text: '', time: this.now(), streaming: true };
  this.messages.push(botMsg);
  this.scrollBottom();
 
  // ── Appel streaming via fetch (EventSource ne supporte pas POST) ──
  this.streamChat(text, botMsg);
}
 
sendSuggestion(s: string): void { this.inputText = s; this.sendMessage(); }
 
refreshSuggestions(): void {
  const pool = [
    'Trouver des publications en NLP',
    'Expliquer la différence CNN vs Transformer',
    'Comment évaluer un modèle de classification ?',
    'Rédiger un abstract scientifique',
    'Publications en cybersécurité IA',
    'Métriques pour la génération de texte',
    'Différence entre fine-tuning et RAG',
    'Comment choisir un dataset d\'entraînement ?',
  ];
  this.suggestions = pool.sort(() => Math.random() - 0.5).slice(0, 4);
  this.cdr.markForCheck();
}
 
resetChat(): void {
  // Réinitialiser côté backend
  this.http.delete(`http://localhost:8080/api/chat/session/${this.sessionId}`)
    .subscribe();
  this.messages  = [];
  this.sessionId = this.generateSessionId();
  this.cdr.markForCheck();
}
 
// ── Streaming via fetch API ───────────────────────────────────
private async streamChat(userMessage: string, botMsg: ChatMessage): Promise<void> {
  try {
    const response = await fetch('http://localhost:8080/api/chat/stream', {
      method : 'POST',
      headers: {
        'Content-Type' : 'application/json',
        'Authorization': `Bearer ${this.getToken()}`,
      },
      body: JSON.stringify({
        sessionId : this.sessionId,
        message   : userMessage,
      }),
    });
 
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
 
    const reader  = response.body!.getReader();
    const decoder = new TextDecoder('utf-8');
 
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
 
      // Décoder le chunk SSE : "data: token\n\n"
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n');
 
      for (const line of lines) {
        if (line.startsWith('data:')) {
          const token = line.slice(5); // retirer "data:"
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
    // Fallback : appel non-streaming si le streaming échoue
    console.warn('Streaming failed, using fallback:', err);
    this.fallbackChat(userMessage, botMsg);
  }
}
 
// ── Fallback non-streaming ────────────────────────────────────
private fallbackChat(userMessage: string, botMsg: ChatMessage): void {
  this.http.post<{ response: string }>(
    'http://localhost:8080/api/chat/message',
    { sessionId: this.sessionId, message: userMessage },
    { headers: { Authorization: `Bearer ${this.getToken()}` } }
  ).subscribe({
    next: (res) => {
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
    }
  });
}
 
// ── Helpers ───────────────────────────────────────────────────
private addBotMessage(text: string): void {
  this.messages.push({ role: 'bot', text, time: this.now() });
  this.scrollBottom();
  this.cdr.markForCheck();
}
 
private now(): string {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
 
private scrollBottom(): void {
  setTimeout(() => {
    const el = document.querySelector('.chat-messages');
    if (el) el.scrollTop = el.scrollHeight;
  }, 30);
}
 
private getToken(): string {
  return localStorage.getItem('limtic_access_token') ?? '';
}
/** Convertit le Markdown basique en HTML propre */
formatBotMessage(text: string): string {
  if (!text) return '';

  let html = text
    // ── Listes numérotées : 1. texte → <li>
    .replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>')
    // ── Listes à puces : * texte ou - texte → <li>
    .replace(/^[\*\-]\s+(.+)$/gm, '<li class="bullet">$1</li>')
    // ── Entourer les <li> consécutifs dans <ol> ou <ul>
    .replace(/((?:<li>.*<\/li>\n?)+)/gs, (match) => {
      const isBullet = match.includes('class="bullet"');
      const tag = isBullet ? 'ul' : 'ol';
      return `<${tag} class="chat-list">${match}</${tag}>`;
    })
    // ── **texte** → titre section
    .replace(/\*\*(.*?)\*\*/g, '<strong class="chat-section-title">$1</strong>')
    // ── Formules mathématiques
    .replace(/([A-Z]\d?\s*=\s*[^\n<]+)/g, '<code class="chat-formula">$1</code>')
    // ── Paragraphes : double saut de ligne
    .replace(/\n{2,}/g, '\n')
    // ── Retour à la ligne simple
    .replace(/\n/g, '<br>');

  // Entourer dans un wrapper
  return `<div class="chat-formatted">${html}</div>`;
}
}