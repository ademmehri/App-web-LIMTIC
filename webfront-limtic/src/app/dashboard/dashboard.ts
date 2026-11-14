import {
  Component, OnInit, OnDestroy,
  ViewEncapsulation, ChangeDetectionStrategy, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule, DatePipe }        from '@angular/common';
import { RouterModule }                  from '@angular/router';
import { Subject, takeUntil, forkJoin } from 'rxjs';



import { SoumettrePublication } from '../soumettre-publication/soumettre-publication';
import { MesPublications }               from '../mes-publications/mes-publications';
import { GestionProjets }                from '../gestion-projets/gestion-projets';
import { GestionNews }                   from '../gestion-news/gestion-news';
import { GestionHome }                   from '../gestion-home/gestion-home';
import { DashboardStats, PublicationResponse } from '../models/publication.model';
import { AuthService } from '../services/auth-service';
import { PublicationService } from '../services/publication-service';

type ActivePage = 'dashboard' | 'mes-publications' | 'projets' | 'news' | 'home-content';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule, RouterModule, DatePipe,
    SoumettrePublication,
    MesPublications,
    GestionProjets,
    GestionNews,
    GestionHome,
  ],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css'],
  encapsulation:   ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard implements OnInit, OnDestroy {
refreshPubs = 0;
  private destroy$ = new Subject<void>();

  // ── Pages ────────────────────────────────────────────────────────────────
  activePage: ActivePage = 'dashboard';
  showSoumettre = false;

  // ── Dashboard data ────────────────────────────────────────────────────────
  isLoading = true;
  stats: DashboardStats | null = null;
  recentPublications: PublicationResponse[] = [];

  // ── Sidebar — only items that have real pages ─────────────────────────────
 navItems = [
  {
    section: 'Principal',
    items: [
      { id: 'dashboard', label: 'Tableau de bord', icon: 'fa-solid fa-chart-line' },
      { id: 'mes-publications', label: 'Mes Publications', icon: 'fa-solid fa-file-lines', badgeKey: 'enAttente' },
      { id: 'soumettre', label: 'Soumettre', icon: 'fa-solid fa-circle-plus' },
    ],
  },
  {
    section: 'Gestion du site',
    items: [
      { id: 'projets', label: 'Projets', icon: 'fa-solid fa-flask' },
      { id: 'news', label: 'Actualités', icon: 'fa-solid fa-newspaper' },
      { id: 'home-content', label: "Page d'accueil", icon: 'fa-solid fa-house' },
    ],
  },
];

  constructor(
    private auth:               AuthService,
    private publicationService: PublicationService,
    private cdr:                ChangeDetectorRef,
  ) {}

  ngOnInit(): void { this.loadDashboard(); }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── User from JWT ─────────────────────────────────────────────────────────
  get currentUser() { return this.auth.user(); }

  get userInitials(): string {
    const u = this.currentUser;
    if (!u) return '?';
    return `${u.prenom?.[0] ?? ''}${u.nom?.[0] ?? ''}`.toUpperCase();
  }

  get userFullName(): string {
    const u = this.currentUser;
    if (!u) return 'Chercheur';
    return `${u.prenom} ${u.nom}`;
  }

  get userRole(): string {
    const u = this.currentUser;
    if (!u) return '';
    return u.role === 'ADMIN' ? 'Administrateur' : 'Chercheur';
  }

  get userEmail(): string { return this.currentUser?.email ?? ''; }

  // ── Navigation ────────────────────────────────────────────────────────────


navigate(id: string): void {
  if (id === 'soumettre') {
    this.showSoumettre = true;
    this.cdr.markForCheck();
    return;
  }
  const pages: Record<string, ActivePage> = {
    dashboard:          'dashboard',
    'mes-publications': 'mes-publications',
    projets:            'projets',
    news:               'news',
    'home-content':     'home-content',
  };
  if (pages[id]) {
    this.activePage    = pages[id];
    this.showSoumettre = false;

    if (id === 'mes-publications') {
      this.refreshPubs++;   // ← forcer le reload à chaque visite
    }

    this.cdr.markForCheck();
  }
}

  isActive(id: string): boolean {
    if (id === 'soumettre') return this.showSoumettre;
    return this.activePage === id && !this.showSoumettre;
  }

  fermerSoumettre(): void { this.showSoumettre = false; this.cdr.markForCheck(); }
  onPublicationSoumise(_p: any): void { this.loadDashboard(); }

  reload(): void { this.loadDashboard(); }

  private loadDashboard(): void {
    this.isLoading = true;
    forkJoin({
      stats:        this.publicationService.getDashboardStats(),
      publications: this.publicationService.mesPublications(),
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ stats, publications }) => {
          this.stats              = stats;
          this.recentPublications = publications.slice(0, 5);
          this.isLoading          = false;
          this.cdr.markForCheck();
        },
        error: () => { this.isLoading = false; this.cdr.markForCheck(); },
      });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  getBadge(item: any): number | null {
    if (item.badge) return item.badge;
    if (item.badgeKey && this.stats) {
      const val = (this.stats as any)[item.badgeKey];
      return val > 0 ? val : null;
    }
    return null;
  }

  getStatutClass(s: string): string {
    return ({ PUBLIEE: 'publiee', EN_ATTENTE: 'attente', REJETEE: 'rejetee' } as any)[s] ?? '';
  }
  getStatutLabel(s: string): string {
    return ({ PUBLIEE: 'Publiée', EN_ATTENTE: 'En attente', REJETEE: 'Rejetée' } as any)[s] ?? s;
  }

  getGaugeDashoffset(): number {
    if (!this.stats) return 204;
    return 204 - 204 * (this.stats.tauxCitation / 100);
  }
  getBarHeight(count: number): number {
    if (!this.stats?.activiteHebdo?.length) return 10;
    const max = Math.max(...this.stats.activiteHebdo.map(a => a.count));
    return Math.max(8, (count / max) * 88);
  }
  getDomaineBarWidth(count: number): number {
    if (!this.stats?.publicationsParDomaine?.length) return 0;
    const max = Math.max(...this.stats.publicationsParDomaine.map(d => d.count));
    return Math.round((count / max) * 100);
  }
  isMaxActivity(count: number): boolean {
    if (!this.stats?.activiteHebdo?.length) return false;
    return count === Math.max(...this.stats.activiteHebdo.map(a => a.count));
  }



  get pageTitle(): string {
    const titles: Record<ActivePage, string> = {
      dashboard:           'Tableau de bord',
      'mes-publications':  'Mes Publications',
      projets:             'Gestion des Projets',
      news:                'Actualités & Annonces',
      'home-content':      "Page d'accueil",
    };
    return titles[this.activePage];
  }
  logout(): void {
  this.auth.deconnecter();
}
// ══════════════════════════════════════════════════════════
// Ajouter dans la classe Dashboard — dashboard.ts
// ══════════════════════════════════════════════════════════

// 1. Couleurs du donut (comme Flup)
readonly donutColors = ['#c6f135','#3b82f6','#f97316','#8b5cf6','#22c55e','#ef4444'];

// 2. Getter donut segments calculés depuis stats
get donutSegments(): { offset: number; rotate: number }[] {
  if (!this.stats?.publicationsParDomaine?.length) return [];
  const total = this.stats.publicationsParDomaine.reduce((s, d) => s + d.count, 0);
  const circumference = 314; // 2 * PI * 50
  let cumulative = 0;
  return this.stats.publicationsParDomaine.map(d => {
    const pct    = d.count / total;
    const dash   = circumference * (1 - pct);
    const rotate = cumulative * 360 - 90;
    cumulative  += pct;
    return { offset: dash, rotate };
  });
}



// 4. todayDate (déjà présent — vérifier)
get todayDate(): string {
  return new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
}