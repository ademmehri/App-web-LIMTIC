import { Component, Input, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule }  from '@angular/common';
import { RouterModule }  from '@angular/router';
import { FormsModule }   from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';

import { AuthService }   from '../services/auth-service';
import { AuthResponse }  from '../models/auth.model';
import { Router }        from '@angular/router';
import {
  RecommandationService,
  DomaineSimple,
} from '../services/recommandationservice';

@Component({
  selector:    'app-navbar',
  standalone:  true,
  imports:     [CommonModule, RouterModule, FormsModule],
  templateUrl: './navbar.html',
  styleUrl:    './navbar.css',
})
export class Navbar implements OnInit, OnDestroy {
  @Input() transparent = false;

  private destroy$ = new Subject<void>();

  // ── nav state ─────────────────────────────────────────────────────────
  menuOpen      = false;
  isLoggedIn    = false;
  isAdmin       = false;
  isUtilisateur = false;
  currentUser: { name: string; initials: string } | null = null;

  navItems = [
    { label: 'Accueil',      link: '/home' },
    { label: 'Publications', link: '/publications' },
    { label: 'Projets',      link: '/projects' },
    { label: 'Actualité',    link: '/projects' },
  ];

  // ── modal profil state ────────────────────────────────────────────────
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

  // ── domaines ──────────────────────────────────────────────────────────
  tousLesDomaines:      DomaineSimple[] = [];
  domainesSelectionnes: number[]        = [];

  constructor(
    private authService: AuthService,
    private router:      Router,
    private recSvc:      RecommandationService,
    private cdr:         ChangeDetectorRef,
  ) {}

  // =========================================================================
  //  CYCLE DE VIE
  // =========================================================================

  ngOnInit():  void { this.syncUser(); }
  ngDoCheck(): void { this.syncUser(); }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================================
  //  SYNC UTILISATEUR
  // =========================================================================

  private syncUser(): void {
    const user: AuthResponse | null = this.authService.user();
    this.isLoggedIn    = !!user;
    this.isAdmin       = this.authService.isAdmin();
    this.isUtilisateur = user?.role === 'ROLE_UTILISATEUR';

    if (user) {
      const full  = `${user.prenom ?? ''} ${user.nom ?? ''}`.trim();
      const parts = full.split(' ').filter(Boolean);
      this.currentUser = {
        name:     full,
        initials: parts.map(p => p[0].toUpperCase()).slice(0, 2).join(''),
      };
    } else {
      this.currentUser = null;
    }
  }

  // =========================================================================
  //  DOMAINES
  // =========================================================================

  private chargerTousLesDomaines(): void {
    this.recSvc.listerDomaines()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  d  => { this.tousLesDomaines = d;
               this.cdr.markForCheck(); // ← ajout
         },
        error: () => {},
      });
  }

  private chargerDomainesUtilisateur(): void {
    this.recSvc.obtenirDomainesUtilisateur()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  d  => { this.domainesSelectionnes = d.map(x => x.id);
                 this.cdr.markForCheck(); // ← ajout
         },
        error: () => {},
      });
  }

  private sauvegarderDomaines(): void {
    this.recSvc.mettreAJourDomaines(this.domainesSelectionnes)
      .pipe(takeUntil(this.destroy$))
      .subscribe({ error: () => {} });
  }

  estSelectionne(id: number): boolean {
    return this.domainesSelectionnes.includes(id);
  }

  toggleDomaine(id: number): void {
    this.domainesSelectionnes = this.estSelectionne(id)
      ? this.domainesSelectionnes.filter(d => d !== id)
      : [...this.domainesSelectionnes, id];
  }

  trackByDomaine(_: number, d: DomaineSimple): number { return d.id; }

  // =========================================================================
  //  MODAL PROFIL
  // =========================================================================

  ouvrirProfil(): void {
    const u = this.authService.user();
    if (!u) return;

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

    // ── Validations ──────────────────────────────────────────────────────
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

    // ── Sauvegarder domaines en parallèle ────────────────────────────────
    this.sauvegarderDomaines();

    // ── Modifier profil ──────────────────────────────────────────────────
    this.authService.modifierProfil({
      nom:    this.profilForm.nom,
      prenom: this.profilForm.prenom,
      email:  this.profilForm.email,
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        // Changement de mot de passe si renseigné
        if (this.profilForm.nouveauMotDePasse && this.profilForm.ancienMotDePasse) {
          this.authService.changerMotDePasse(
            this.profilForm.ancienMotDePasse,
            this.profilForm.nouveauMotDePasse,
          ).pipe(takeUntil(this.destroy$)).subscribe({
            next: () => {
              this.profilLoading = false;
              this.profilSucces  = true;
              // Déconnexion après changement de mot de passe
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

  // =========================================================================
  //  NAV HELPERS
  // =========================================================================

  toggleMenu(): void { this.menuOpen = !this.menuOpen; }
  closeMenu():  void { this.menuOpen = false; }
  logout():     void { this.authService.deconnecter(); }
}