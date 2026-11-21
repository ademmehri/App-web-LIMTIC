import {
  ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, computed, effect, inject, untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, filter, takeUntil } from 'rxjs';

import { AuthService } from '../services/auth-service';
import { RecommandationService, DomaineSimple } from '../services/recommandationservice';
import { I18nService } from '../i18n/i18n.service';
import { ProfileModalService } from '../services/profile-modal.service';
import { CONTACT_LINK, MAIN_LINKS, SiteLink } from '../data/site-links';
import { SiteSettingsService } from '../services/site-settings.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.css', './profil-modal.css'],
})
export class Navbar implements OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly recSvc = inject(RecommandationService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly i18n = inject(I18nService);
  private readonly profileModal = inject(ProfileModalService);

  private destroy$ = new Subject<void>();

  // ── Liens & identité ──────────────────────────────────────────────────
  readonly links = MAIN_LINKS;
  readonly contactLink = CONTACT_LINK;
  protected readonly site = inject(SiteSettingsService);

  // ── État utilisateur (dérivé du signal AuthService) ──────────────────
  readonly isLoggedIn = computed(() => !!this.authService.user());
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly isUtilisateur = computed(() => this.authService.user()?.role === 'ROLE_UTILISATEUR');
  readonly currentUser = computed(() => {
    const user = this.authService.user();
    if (!user) return null;
    const full = `${user.prenom ?? ''} ${user.nom ?? ''}`.trim();
    const parts = full.split(' ').filter(Boolean);
    return {
      name: full,
      initials: parts.map(p => p[0].toUpperCase()).slice(0, 2).join(''),
    };
  });

  // ── UI ────────────────────────────────────────────────────────────────
  menuOpen = false;
  userMenuOpen = false;
  searchQuery = '';
  /** Sous-menu ouvert (desktop). */
  openSub: string | null = null;

  // ── Modal profil ──────────────────────────────────────────────────────
  profilOuvert  = false;
  profilLoading = false;
  profilSucces  = false;
  profilErreur: string | null = null;
  profilErreurEmail = '';
  profilErreurMdp   = '';
  showProfilPwd     = false;

  profilForm = {
    prenom:            '',
    nom:               '',
    email:             '',
    ancienMotDePasse:  '',
    nouveauMotDePasse: '',
  };

  // ── Domaines ──────────────────────────────────────────────────────────
  tousLesDomaines:      DomaineSimple[] = [];
  domainesSelectionnes: number[]        = [];

  constructor() {
    // Fermer les menus à chaque navigation
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntil(this.destroy$))
      .subscribe(() => { this.menuOpen = false; this.userMenuOpen = false; this.openSub = null; });

    // Ouverture de « Mon profil » demandée par une page (ex. recommandations)
    let handled = this.profileModal.requests();
    effect(() => {
      const n = this.profileModal.requests();
      if (n === handled) return;
      handled = n;
      untracked(() => { this.ouvrirProfil(); this.cdr.markForCheck(); });
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================================
  //  RECHERCHE & LANGUE
  // =========================================================================

  onSearch(): void {
    const q = this.searchQuery.trim();
    this.router.navigate(['/publications'], { queryParams: q ? { q } : {} });
    this.menuOpen = false;
  }

  setLang(lang: 'fr' | 'en'): void { this.i18n.setLang(lang); }

  // =========================================================================
  //  MENUS
  // =========================================================================

  toggleMenu(): void { this.menuOpen = !this.menuOpen; }
  closeMenu():  void { this.menuOpen = false; }
  toggleUserMenu(): void { this.userMenuOpen = !this.userMenuOpen; }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.profilOuvert) { this.fermerProfil(); return; }
    this.menuOpen = false;
    this.userMenuOpen = false;
    this.openSub = null;
  }

  toggleSub(key: string): void {
    this.openSub = this.openSub === key ? null : key;
  }

  /** Sur l'accueil, un lien doté de `homeFragment` vise la section de la page. */
  linkFragment(link: SiteLink): string | undefined {
    return link.homeFragment && this.isHome() ? link.homeFragment : link.fragment;
  }

  linkPath(link: SiteLink): string {
    return link.homeFragment && this.isHome() ? '/home' : link.path;
  }

  /** Déjà sur l'accueil : défilement doux vers la section (aussi au deuxième clic). */
  onLinkClick(event: MouseEvent, link: SiteLink): void {
    this.closeMenu();
    if (!link.homeFragment || !this.isHome()) return;
    const target = document.getElementById(link.homeFragment);
    if (!target) return;
    event.preventDefault();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  private isHome(): boolean {
    const path = this.router.url.split(/[?#]/)[0];
    return path === '/' || path === '/home';
  }

  /** Lien de menu actif pour toute une rubrique (ex. /laboratoire/...). */
  isSection(prefix: string): boolean {
    return this.router.url.startsWith(prefix);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.openSub && !(event.target as HTMLElement).closest?.('.navbar__item')) this.openSub = null;
    if (!this.userMenuOpen) return;
    const menu = this.host.nativeElement.querySelector('.user-menu');
    if (menu && !menu.contains(event.target as Node)) this.userMenuOpen = false;
  }

  logout(): void {
    this.userMenuOpen = false;
    this.authService.deconnecter();
  }

  // =========================================================================
  //  DOMAINES
  // =========================================================================

  private chargerTousLesDomaines(): void {
    this.recSvc.listerDomaines()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  d => { this.tousLesDomaines = d; this.cdr.markForCheck(); },
        error: () => {},
      });
  }

  private chargerDomainesUtilisateur(): void {
    this.recSvc.obtenirDomainesUtilisateur()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  d => { this.domainesSelectionnes = d.map(x => x.id); this.cdr.markForCheck(); },
        error: () => {},
      });
  }

  private sauvegarderDomaines(): void {
    this.recSvc.mettreAJourDomaines(this.domainesSelectionnes)
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: () => this.profileModal.notifySaved(), error: () => {} });
  }

  trackByDomaine(_: number, d: DomaineSimple): number { return d.id; }

  estSelectionne(id: number): boolean {
    return this.domainesSelectionnes.includes(id);
  }

  toggleDomaine(id: number): void {
    this.domainesSelectionnes = this.estSelectionne(id)
      ? this.domainesSelectionnes.filter(d => d !== id)
      : [...this.domainesSelectionnes, id];
  }

  // =========================================================================
  //  MODAL PROFIL (inchangé fonctionnellement)
  // =========================================================================

  ouvrirProfil(): void {
    const u = this.authService.user();
    if (!u) return;
    this.userMenuOpen = false;

    this.profilForm = {
      prenom:            u.prenom ?? '',
      nom:               u.nom    ?? '',
      email:             u.email  ?? '',
      ancienMotDePasse:  '',
      nouveauMotDePasse: '',
    };

    this.profilSucces      = false;
    this.profilErreur      = null;
    this.profilErreurMdp   = '';
    this.profilErreurEmail = '';
    this.showProfilPwd     = false;
    this.profilOuvert      = true;

    this.chargerTousLesDomaines();
    this.chargerDomainesUtilisateur();
  }

  fermerProfil(): void {
    this.profilOuvert  = false;
    this.profilSucces  = false;
    this.profilErreur  = null;
    this.showProfilPwd = false;
  }

  sauvegarderProfil(): void {
    this.profilErreurMdp   = '';
    this.profilErreurEmail = '';
    this.profilSucces      = false;
    this.profilErreur      = null;

    if (!this.profilForm.nom.trim() || !this.profilForm.prenom.trim()) {
      this.profilErreur = 'Le nom et le prénom sont obligatoires.';
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(this.profilForm.email)) {
      this.profilErreurEmail = 'Adresse e-mail invalide.';
      return;
    }

    if (this.profilForm.nouveauMotDePasse) {
      if (!this.profilForm.ancienMotDePasse) {
        this.profilErreurMdp = 'Veuillez saisir votre ancien mot de passe.';
        return;
      }
      if (this.profilForm.nouveauMotDePasse.length < 8) {
        this.profilErreurMdp = 'Le nouveau mot de passe doit contenir au moins 8 caractères.';
        return;
      }
    }

    this.profilLoading = true;
    this.sauvegarderDomaines();

    this.authService.modifierProfil({
      nom:    this.profilForm.nom,
      prenom: this.profilForm.prenom,
      email:  this.profilForm.email,
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        if (this.profilForm.nouveauMotDePasse && this.profilForm.ancienMotDePasse) {
          this.authService.changerMotDePasse(
            this.profilForm.ancienMotDePasse,
            this.profilForm.nouveauMotDePasse,
          ).pipe(takeUntil(this.destroy$)).subscribe({
            next: () => {
              this.profilLoading = false;
              this.profilSucces  = true;
              setTimeout(() => {
                this.fermerProfil();
                this.authService.deconnecter();
              }, 1800);
            },
            error: (err) => {
              this.profilLoading = false;
              this.profilErreurMdp = (err?.status === 400 || err?.status === 401)
                ? 'Ancien mot de passe incorrect.'
                : 'Erreur lors du changement de mot de passe.';
            },
          });
        } else {
          this.profilLoading = false;
          this.profilSucces  = true;
          setTimeout(() => this.fermerProfil(), 1800);
        }
      },
      error: (err) => {
        this.profilLoading = false;
        if (err?.status === 409) {
          this.profilErreurEmail = 'Cet email est déjà utilisé.';
        } else {
          this.profilErreur = err?.error?.message ?? 'Erreur lors de la mise à jour.';
        }
      },
    });
  }
}
