import {
  Component, OnInit, OnDestroy,
  ViewEncapsulation, ChangeDetectorRef, ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { signal } from '@angular/core';

import { AdminService } from '../services/admin-service';

import { PublicationResponse } from '../models/publication.model';

import { Compte } from '../models/compte.model';
import { Domaine } from '../models/domain.model';
import { Chercheur } from '../models/moderator.model';
import { PublicationService } from '../services/publication-service';
interface IaResult {
  motsCles?       : string[];
  resume?         : string;
  classification? : string;
  explication?    : string;
  recommandations?: string[];
  // score interne pour la recommandation
  score?          : number;   // 0-100
}
@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, DatePipe, FormsModule],
  templateUrl: './admin-dashboard.html',
  styleUrls: ['./admin-dashboard.css'],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class AdminDashboard implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
iaResults  : Record<number, IaResult>  = {};   // résultats par pub.id
iaLoading  : Record<number, string | null> = {}; // 'analyser' | 'classifier' | 'resumer' | null
expandedPubId: number | null = null;
  // UI State
  activeSection: 'dashboard' | 'chercheurs' | 'publications' | 'domaines' | 'comptes' = 'dashboard';
  searchTerm: string = '';
  isLoading = signal(true);
  showModal = false;
  modalMode: 'add' | 'edit' = 'add';
  
  // Search and filter — per section
  searchChercheur = '';
  searchPublication = '';
  searchDomaine = '';
  searchCompte = '';
  filterDomaineNom = '';
  filterStatut = '';
  filterRole = '';
  selectedDomaine: Domaine | null = null;  // for edit form context

  // Data
  chercheurs: Chercheur[] = [];
  publications: PublicationResponse[] = [];
  domaines: Domaine[] = [];
  comptes: Compte[] = [];
  stats = {
    totalChercheurs: 0,
    totalPublications: 0,
    totalDomaines: 0,
    totalComptes: 0,
    publicationsEnAttente: 0,
  };

  // Form data
  selectedChercheur: Chercheur | null = null;
  selectedPublication: PublicationResponse | null = null;
  selectedCompte: Compte | null = null;

  // Form models
  chercheurForm = {
    // Account fields (for creation)
    nom: '',
    prenom: '',
    email: '',
    motDePasse: '',
    // Chercheur fields
    telephone: '',
    institution: '',
    domaines: [] as number[],
  };

  publicationForm = {
    titre: '',
    resume: '',
    doi: '',
    anneePublication: new Date().getFullYear(),
    chercheurId: 0,
    motsCles: [] as string[],
  };

  motCleInput = '';
  fichierPdf: File | null = null;
  nomFichier = '';
  errorMsgPdf: string | null = null;

  domaineForm = {
    nom: '',
    description: '',
  };

  compteForm = {
    email: '',
    password: '',
    nom: '',
    prenom: '',
    role: 'ROLE_UTILISATEUR',
  };

  navItems: { id: 'dashboard' | 'chercheurs' | 'publications' | 'domaines' | 'comptes'; label: string; icon: string }[] = [
{
  id: 'dashboard',
  label: 'Tableau de bord',
  icon: 'fa-solid fa-chart-line'
},
{
  id: 'chercheurs',
  label: 'Chercheurs',
  icon: 'fa-solid fa-users'
},
{
  id: 'publications',
  label: 'Publications',
  icon: 'fa-solid fa-file-lines'
},
{
  id: 'domaines',
  label: 'Domaines',
  icon: 'fa-solid fa-tags'
},
{
  id: 'comptes',
  label: 'Comptes',
  icon: 'fa-solid fa-key'
}
  ];

  constructor(
    private adminService: AdminService,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private iaService: PublicationService,
  ) {}

  ngOnInit() {
    this.loadAllData();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ════════════════════════════════════════════════════ LOAD DATA
  loadAllData() {
    this.isLoading.set(true);
    Promise.all([
      this.loadChercheurs(),
      this.loadPublications(),
      this.loadDomaines(),
      this.loadComptes(),
    ]).then(() => {
      this.updateStats();
      this.isLoading.set(false);
      this.cdr.markForCheck();
    }).catch(() => {
      this.isLoading.set(false);
      this.cdr.markForCheck();
    });
  }

  // Reload all data after any modification to ensure consistency across tabs
  private reloadAllDataAfterChange(): Promise<void> {
    return Promise.all([
      this.loadChercheurs(),
      this.loadPublications(),
      this.loadDomaines(),
      this.loadComptes(),
    ]).then(() => {
      this.updateStats();
      this.cdr.detectChanges();
    });
  }

  private loadChercheurs(): Promise<void> {
    return this.adminService
      .getChercheurs()
      .toPromise()
      .then(data => {
        console.log('Chercheurs loaded:', data);
        this.chercheurs = data || [];
        this.cdr.markForCheck();
      })
      .catch(err => {
        console.error('Error loading chercheurs:', err);
        this.chercheurs = [];
        this.cdr.markForCheck();
      });
  }

  private loadPublications(): Promise<void> {
    return this.adminService
      .getPublications()
      .toPromise()
      .then(data => {
        console.log('Publications loaded:', data);
        this.publications = data || [];
        this.cdr.markForCheck();
      })
      .catch(err => {
        console.error('Error loading publications:', err);
        this.publications = [];
        this.cdr.markForCheck();
      });
  }

  private loadDomaines(): Promise<void> {
    return this.adminService
      .getDomaines()
      .toPromise()
      .then(data => {
        console.log('Domaines loaded:', data);
        this.domaines = data || [];
        this.cdr.markForCheck();
      })
      .catch(err => {
        console.error('Error loading domaines:', err);
        this.domaines = [];
        this.cdr.markForCheck();
      });
  }

  private loadComptes(): Promise<void> {
    return this.adminService
      .getComptes()
      .toPromise()
      .then(data => {
        console.log('Comptes loaded:', data);
        this.comptes = data || [];
        this.cdr.markForCheck();
      })
      .catch(err => {
        console.error('Error loading comptes:', err);
        this.comptes = [];
        this.cdr.markForCheck();
      });
  }

  private updateStats() {
    this.stats = {
      totalChercheurs: this.chercheurs.length,
      totalPublications: this.publications.length,
      totalDomaines: this.domaines.length,
      totalComptes: this.comptes.length,
      publicationsEnAttente: this.publications.filter(p => p.statut === 'EN_ATTENTE').length,
    };
  }

  // ════════════════════════════════════════════════════ NAVIGATION
  setActiveSection(section: 'dashboard' | 'chercheurs' | 'publications' | 'domaines' | 'comptes') {
    this.activeSection = section;
    this.searchTerm = '';
    this.selectedDomaine = null;
    this.cdr.markForCheck();
  }

  // ════════════════════════════════════════════════════ CHERCHEURS
  openChercheurModal(chercheur?: Chercheur) {
    if (chercheur) {
      this.modalMode = 'edit';
      this.selectedChercheur = chercheur;
      this.chercheurForm = {
        nom: chercheur.compte?.nom || '',
        prenom: chercheur.compte?.prenom || '',
        email: chercheur.compte?.email || '',
        motDePasse: '',
        telephone: chercheur.telephone || '',
        institution: chercheur.institution || '',
        domaines: chercheur.domaines?.map(d => d.id) || [],
      };
    } else {
      this.modalMode = 'add';
      this.selectedChercheur = null;
      this.resetChercheurForm();
    }
    this.showModal = true;
    this.cdr.markForCheck();
  }

  saveChercheur() {
    if (this.selectedChercheur && this.modalMode === 'edit') {
      // Update existing chercheur
      const request = {
        nom: this.chercheurForm.nom,
        prenom: this.chercheurForm.prenom,
        telephone: this.chercheurForm.telephone,
        institution: this.chercheurForm.institution,
        domaineIds: this.chercheurForm.domaines,
      };
      this.adminService
        .updateChercheur(this.selectedChercheur.id, request)
        .subscribe({
          next: () => {
            this.closeModal();
            this.reloadAllDataAfterChange();
          },
          error: (err) => {
            console.error('Erreur lors de la mise à jour:', err);
            alert('Erreur lors de la mise à jour: ' + (err.error?.message || 'Erreur inconnue'));
          },
        });
    } else {
      // Create new chercheur (requires account fields)
      if (!this.chercheurForm.nom.trim() || !this.chercheurForm.prenom.trim() || 
          !this.chercheurForm.email.trim() || !this.chercheurForm.motDePasse.trim() ||
          !this.chercheurForm.telephone.trim() || !this.chercheurForm.institution.trim() ||
          this.chercheurForm.domaines.length === 0) {
        alert('Veuillez remplir tous les champs et sélectionner au moins un domaine');
        return;
      }
      
      const request = {
        nom: this.chercheurForm.nom,
        prenom: this.chercheurForm.prenom,
        email: this.chercheurForm.email,
        motDePasse: this.chercheurForm.motDePasse,
        telephone: this.chercheurForm.telephone,
        institution: this.chercheurForm.institution,
        domaineIds: this.chercheurForm.domaines,
      };
      this.adminService
        .createChercheur(request)
        .subscribe({
          next: () => {
            this.closeModal();
            this.resetChercheurForm();
            this.reloadAllDataAfterChange();
          },
          error: (err) => {
            console.error('Erreur lors de la création:', err);
            alert('Erreur lors de la création: ' + (err.error?.message || 'Erreur inconnue'));
          },
        });
    }
  }

  deleteChercheur(chercheur: Chercheur) {
    if (confirm(`Êtes-vous sûr de vouloir supprimer ${chercheur.compte?.nom} ${chercheur.compte?.prenom}?`)) {
      this.adminService
        .deleteChercheur(chercheur.id)
        .subscribe({
          next: () => {
            this.reloadAllDataAfterChange();
          },
          error: () => alert('Erreur lors de la suppression'),
        });
    }
  }

  private resetChercheurForm() {
    this.chercheurForm = {
      nom: '',
      prenom: '',
      email: '',
      motDePasse: '',
      telephone: '',
      institution: '',
      domaines: [],
    };
  }

  getChercheurFullName(chercheur: Chercheur): string {
    return `${chercheur.compte?.nom || ''} ${chercheur.compte?.prenom || ''}`.trim();
  }

  // Data visualization methods
  getPercentage(value: number, total: number): number {
    return total > 0 ? Math.round((value / total) * 100) : 0;
  }

  getCircleDashArray(value: number, total: number): string {
    const percentage = this.getPercentage(value, total);
    const circumference = 2 * Math.PI * 40; // radius = 40
    const dashArray = (percentage / 100) * circumference;
    return `${dashArray} ${circumference}`;
  }

  getPublicationYears(): number[] {
    const years = [...new Set(this.publications.map(p => p.anneePublication))];
    return years.sort((a, b) => a - b);
  }

  getPublicationCountByYear(year: number): number {
    return this.publications.filter(p => p.anneePublication === year).length;
  }

  getPublicationHeightByYear(year: number): number {
    const counts = this.getPublicationYears().map(y => this.getPublicationCountByYear(y));
    const maxCount = Math.max(...counts, 1);
    return (this.getPublicationCountByYear(year) / maxCount) * 100;
  }

  getDomainPublicationCount(domainId: number): number {
    let count = 0;
    this.publications.forEach(pub => {
      // This would need proper domain mapping, simplified for now
      if (Math.random() > 0.5) count++; // Placeholder - would need actual domain relationship
    });
    return count;
  }

  

  getActivityTimeline(): { type: string; title: string; description: string; date: string; time: string }[] {
    const activities: { type: string; title: string; description: string; date: string; time: string }[] = [];
    
    // Add recent publications
    this.publications.slice(0, 5).forEach(pub => {
      activities.push({
        type: 'publication',
        title: 'Nouvelle Publication',
        description: pub.titre?.substring(0, 50) + '...',
        date: new Date(pub.dateCreation).toLocaleDateString('fr-FR'),
        time: new Date(pub.dateCreation).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      });
    });

    // Add recent researchers
    this.chercheurs.slice(0, 3).forEach(chercheur => {
      activities.push({
        type: 'researcher',
        title: 'Nouveau Chercheur',
        description: `${chercheur.compte?.nom} ${chercheur.compte?.prenom} - ${chercheur.institution}`,
        date: new Date(chercheur.dateCreation).toLocaleDateString('fr-FR'),
        time: new Date(chercheur.dateCreation).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      });
    });

    return activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  // ════════════════════════════════════════════════════ PUBLICATIONS
  openPublicationModal(publication?: PublicationResponse) {
    if (publication) {
      this.modalMode = 'edit';
      this.selectedPublication = publication;
      this.publicationForm = {
        titre: publication.titre,
        resume: publication.resume || '',
        doi: publication.doi || '',
        anneePublication: publication.anneePublication,
        chercheurId: publication.compteId || 0,
        motsCles: publication.motsCles || [],
      };
      this.motCleInput = '';
      this.fichierPdf = null;
      this.nomFichier = '';
      this.errorMsgPdf = null;
    } else {
      this.modalMode = 'add';
      this.selectedPublication = null;
      this.resetPublicationForm();
    }
    this.showModal = true;
    this.cdr.markForCheck();
  }

  savePublication() {
    const formData = new FormData();
    formData.append('titre', this.publicationForm.titre);
    formData.append('resume', this.publicationForm.resume);
    if (this.publicationForm.doi) formData.append('doi', this.publicationForm.doi);
    formData.append('anneePublication', this.publicationForm.anneePublication.toString());
    this.publicationForm.motsCles.forEach((mc) => formData.append('motsCles', mc));
    if (this.publicationForm.chercheurId > 0) {
      formData.append('compteId', this.publicationForm.chercheurId.toString());
    }
    if (this.fichierPdf) {
      formData.append('fichierPdf', this.fichierPdf);
    }

    if (this.selectedPublication && this.modalMode === 'edit') {
      this.adminService
        .updatePublication(this.selectedPublication.id, formData)
        .subscribe({
          next: () => {
            this.closeModal();
            this.reloadAllDataAfterChange();
          },
          error: () => alert('Erreur lors de la mise à jour'),
        });
    } else {
      this.adminService
        .createPublication(formData)
        .subscribe({
          next: () => {
            this.closeModal();
            this.resetPublicationForm();
            this.reloadAllDataAfterChange();
          },
          error: (e) => alert('Erreur lors de la création: ' + JSON.stringify(e.error)),
        });
    }
  }

  // ── Mots-clés et PDF ──────────────────────────────────────────────────────────
  ajouterMotCle(): void {
    const mc = this.motCleInput.trim();
    if (mc && !this.publicationForm.motsCles.includes(mc) && this.publicationForm.motsCles.length < 10) {
      this.publicationForm.motsCles.push(mc);
      this.motCleInput = '';
      this.cdr.markForCheck();
    }
  }

  onMotCleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      this.ajouterMotCle();
    }
  }

  supprimerMotCle(mc: string): void {
    this.publicationForm.motsCles = this.publicationForm.motsCles.filter(m => m !== mc);
    this.cdr.markForCheck();
  }

  onFichierChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file) {
      if (file.type !== 'application/pdf') {
        this.errorMsgPdf = 'Seuls les fichiers PDF sont acceptés.';
        this.cdr.markForCheck();
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        this.errorMsgPdf = 'Le fichier ne doit pas dépasser 20 Mo.';
        this.cdr.markForCheck();
        return;
      }
      this.fichierPdf = file;
      this.nomFichier = file.name;
      this.errorMsgPdf = null;
      this.cdr.markForCheck();
    }
  }

  deletePublication(publication: PublicationResponse) {
    if (confirm(`Êtes-vous sûr de vouloir supprimer "${publication.titre}"?`)) {
      this.adminService
        .deletePublication(publication.id)
        .subscribe({
          next: () => {
            this.reloadAllDataAfterChange();
          },
          error: () => alert('Erreur lors de la suppression'),
        });
    }
  }

  accepterPublication(publication: PublicationResponse) {
    this.adminService.changeStatutPublication(publication.id, 'PUBLIEE').subscribe({
      next: () => this.reloadAllDataAfterChange(),
      error: () => alert('Erreur lors de l\'acceptation'),
    });
  }

  rejeterPublication(publication: PublicationResponse) {
    this.adminService.changeStatutPublication(publication.id, 'REJETEE').subscribe({
      next: () => this.reloadAllDataAfterChange(),
      error: () => alert('Erreur lors du rejet'),
    });
  }


  private resetPublicationForm() {
    this.publicationForm = {
      titre: '',
      resume: '',
      doi: '',
      anneePublication: new Date().getFullYear(),
      chercheurId: 0,
      motsCles: [],
    };
    this.motCleInput = '';
    this.fichierPdf = null;
    this.nomFichier = '';
    this.errorMsgPdf = null;
  }

  // ════════════════════════════════════════════════════ DOMAINES
  openDomaineModal(domaine?: Domaine) {
    if (domaine) {
      this.modalMode = 'edit';
      this.selectedDomaine = domaine;
      this.domaineForm = {
        nom: domaine.nom,
        description: domaine.description || '',
      };
    } else {
      this.modalMode = 'add';
      this.selectedDomaine = null;
      this.resetDomaineForm();
    }
    this.showModal = true;
    this.cdr.markForCheck();
  }

  saveDomaine() {
    if (this.selectedDomaine?.id && this.modalMode === 'edit') {
      const request = {
        nom: this.domaineForm.nom,
        description: this.domaineForm.description,
      };
      this.adminService
        .updateDomaine(this.selectedDomaine.id, request)
        .subscribe({
          next: () => {
            this.closeModal();
            this.reloadAllDataAfterChange();
          },
          error: () => alert('Erreur lors de la mise à jour'),
        });
    } else {
      const request = {
        nom: this.domaineForm.nom,
        description: this.domaineForm.description,
      };
      this.adminService
        .createDomaine(request)
        .subscribe({
          next: () => {
            this.closeModal();
            this.resetDomaineForm();
            this.reloadAllDataAfterChange();
          },
          error: () => alert('Erreur lors de la création'),
        });
    }
  }

  deleteDomaine(domaine: Domaine) {
    if (confirm(`Êtes-vous sûr de vouloir supprimer le domaine "${domaine.nom}"?`)) {
      this.adminService
        .deleteDomaine(domaine.id)
        .subscribe({
          next: () => {
            this.reloadAllDataAfterChange();
          },
          error: () => alert('Erreur lors de la suppression'),
        });
    }
  }

  private resetDomaineForm() {
    this.domaineForm = {
      nom: '',
      description: '',
    };
  }

  // ════════════════════════════════════════════════════ COMPTES
  openCompteModal(compte?: Compte) {
    if (compte) {
      this.modalMode = 'edit';
      this.selectedCompte = compte;
      this.compteForm = {
        email: compte.email,
        password: '',
        nom: compte.nom,
        prenom: compte.prenom,
        role: compte.role,
      };
    } else {
      this.modalMode = 'add';
      this.selectedCompte = null;
      this.resetCompteForm();
    }
    this.showModal = true;
    this.cdr.markForCheck();
  }

  saveCompte() {
    if (this.selectedCompte && this.modalMode === 'edit') {
      const request = {
        email: this.compteForm.email,
        nom: this.compteForm.nom,
        prenom: this.compteForm.prenom,
        role: this.compteForm.role,
      };
      this.adminService
        .updateCompte(this.selectedCompte.id, request)
        .subscribe({
          next: () => {
            this.closeModal();
            this.reloadAllDataAfterChange();
          },
          error: () => alert('Erreur lors de la mise à jour'),
        });
    } else {
      const request = {
        email: this.compteForm.email,
        password: this.compteForm.password,
        nom: this.compteForm.nom,
        prenom: this.compteForm.prenom,
        role: this.compteForm.role,
      };
      this.adminService
        .createCompte(request)
        .subscribe({
          next: () => {
            this.closeModal();
            this.resetCompteForm();
            this.reloadAllDataAfterChange();
          },
          error: () => alert('Erreur lors de la création'),
        });
    }
  }

  deleteCompte(compte: Compte) {
    if (confirm(`Êtes-vous sûr de vouloir supprimer le compte "${compte.email}"?`)) {
      this.adminService
        .deleteCompte(compte.id)
        .subscribe({
          next: () => {
            this.reloadAllDataAfterChange();
          },
          error: (e) => alert('Erreur lors de la suppression' + e),
        });
    }
  }

  private resetCompteForm() {
    this.compteForm = {
      email: '',
      password: '',
      nom: '',
      prenom: '',
      role: 'ROLE_UTILISATEUR',
    };
  }

  // ════════════════════════════════════════════════════ FILTERING & SEARCH
  getFilteredChercheurs(): Chercheur[] {
    const q = this.searchChercheur.toLowerCase().trim();
    return this.chercheurs.filter(c => {
      const text = [
        this.getChercheurFullName(c),
        c.compte?.email ?? '',
        c.telephone ?? '',
        c.institution ?? '',
        ...(c.domaines?.map(d => d.nom) ?? []),
      ].join(' ').toLowerCase();
      const matchesSearch = !q || text.includes(q);
      const matchesDomaine = !this.filterDomaineNom ||
        c.domaines?.some(d => d.nom === this.filterDomaineNom);
      return matchesSearch && matchesDomaine;
    });
  }

  getFilteredPublications(): PublicationResponse[] {
    const q = this.searchPublication.toLowerCase().trim();
    return this.publications.filter(p => {
      const text = [
        p.titre,
        p.resume ?? '',
        p.doi ?? '',
        p.compteNom ?? '',
        String(p.anneePublication),
        ...(p.motsCles ?? []),
      ].join(' ').toLowerCase();
      const matchesSearch = !q || text.includes(q);
      const matchesStatut = !this.filterStatut || p.statut === this.filterStatut;
      return matchesSearch && matchesStatut;
    });
  }

  getFilteredDomaines(): any[] {
    const q = this.searchDomaine.toLowerCase().trim();
    if (!q) return this.domaines;
    return this.domaines.filter(d =>
      (d.nom ?? '').toLowerCase().includes(q) ||
      (d.description ?? '').toLowerCase().includes(q)
    );
  }

  getFilteredComptes(): Compte[] {
    const q = this.searchCompte.toLowerCase().trim();
    return this.comptes.filter(c => {
      const text = [c.email, c.nom, c.prenom, c.role].join(' ').toLowerCase();
      const matchesSearch = !q || text.includes(q);
      const matchesRole = !this.filterRole || c.role === this.filterRole;
      return matchesSearch && matchesRole;
    });
  }

  closeModal() {
    this.showModal = false;
    this.selectedChercheur = null;
    this.selectedPublication = null;
    this.selectedDomaine = null;
    this.selectedCompte = null;
    this.cdr.detectChanges();
  }

  logout() {
    localStorage.removeItem('limtic_access_token');
        localStorage.removeItem('limtic_refresh_token');
                localStorage.removeItem('limtic_user');
    this.router.navigate(['/auth']);
  }
  // Ajouter dans admin.ts

get getPageTitle(): () => string {
  return () => {
    const titles: Record<string, string> = {
      dashboard:    'Tableau de bord',
      chercheurs:   'Gestion des Chercheurs',
      publications: 'Gestion des Publications',
      domaines:     'Gestion des Domaines',
      comptes:      'Gestion des Comptes',
    };
    return titles[this.activeSection] ?? 'Administration';
  };
}

// Couleurs domaines (identiques au dashboard chercheur)
readonly domainColors = ['#c6f135','#3b82f6','#f97316','#8b5cf6','#22c55e','#ef4444'];

getDomainColor(index: number): string {
  return this.domainColors[index % this.domainColors.length];
}

 
// ═════════════════════════════════════════════════════════════
// BOUTON "Analyser" — analyse complète
// ═════════════════════════════════════════════════════════════
iaAnalyser(pub: any): void {
  const texte = [pub.titre, pub.resume, ...(pub.motsCles ?? [])].join(' ');
  this.iaLoading[pub.id] = 'analyser';
  this.expandedPubId     = pub.id;
  this.cdr.markForCheck();
 
  this.iaService.analyser(texte)
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (res) => {
        this.iaResults[pub.id] = {
          motsCles:        res.motsCles,
          resume:          res.resume,
          classification:  res.classification,
          recommandations: res.recommandations,
          score:           this.calcScore(res),
        };
        this.iaLoading[pub.id] = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.iaLoading[pub.id] = null;
        alert('Erreur lors de l\'analyse IA.');
        this.cdr.markForCheck();
      }
    });
}
 
// ═════════════════════════════════════════════════════════════
// BOUTON "Classifier"
// ═════════════════════════════════════════════════════════════
iaClassifier(pub: any): void {
  const texte = [pub.titre, pub.resume].join(' ');
  this.iaLoading[pub.id] = 'classifier';
  this.expandedPubId     = pub.id;
  this.cdr.markForCheck();
 
  this.iaService.classifier(texte)
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (res) => {
        this.iaResults[pub.id] = {
          ...( this.iaResults[pub.id] ?? {} ),
          classification: res.categorie,
          explication:    res.explication,
        };
        this.iaLoading[pub.id] = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.iaLoading[pub.id] = null;
        alert('Erreur lors de la classification.');
        this.cdr.markForCheck();
      }
    });
}
 
// ═════════════════════════════════════════════════════════════
// BOUTON "Résumer"
// ═════════════════════════════════════════════════════════════
iaResumer(pub: any): void {
  this.iaLoading[pub.id] = 'resumer';
  this.expandedPubId     = pub.id;
  this.cdr.markForCheck();
 
  this.iaService.resumerParId(pub.id)
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (res) => {
        this.iaResults[pub.id] = {
          ...( this.iaResults[pub.id] ?? {} ),
          resume: res.resume,
        };
        this.iaLoading[pub.id] = null;
        this.cdr.markForCheck();
      },
      error: () => {
        this.iaLoading[pub.id] = null;
        alert('Erreur lors du résumé IA.');
        this.cdr.markForCheck();
      }
    });
}
 
// ═════════════════════════════════════════════════════════════
// Fermer le panel IA
// ═════════════════════════════════════════════════════════════
fermerIA(pubId: number): void {
  delete this.iaResults[pubId];
  this.expandedPubId = null;
  this.cdr.markForCheck();
}
 
// ═════════════════════════════════════════════════════════════
// Recommandation — calculée depuis les résultats IA
// ═════════════════════════════════════════════════════════════
private calcScore(res: any): number {
  let score = 50; // neutre par défaut
  if (res.motsCles?.length >= 3) score += 15;
  if (res.resume?.length    > 100) score += 15;
  if (res.classification)          score += 10;
  // Si les recommandations contiennent des mots négatifs → baisser
  const negWords = ['insuffisant','incomplet','manque','faible','rejeté','incorrect'];
  const posWords = ['excellent','pertinent','complet','rigoureux','publier','recommandé'];
  const allText  = [...(res.recommandations ?? []), res.resume ?? ''].join(' ').toLowerCase();
  negWords.forEach(w => { if (allText.includes(w)) score -= 12; });
  posWords.forEach(w => { if (allText.includes(w)) score += 8;  });
  return Math.max(0, Math.min(100, score));
}
 
getRecommClass(pubId: number): string {
  const r = this.iaResults[pubId];
  if (!r) return 'recomm-neutral';
  const s = r.score ?? 50;
  if (s >= 75) return 'recomm-publish';
  if (s >= 45) return 'recomm-review';
  return 'recomm-reject';
}
 
getRecommIcon(pubId: number): string {
  const cls = this.getRecommClass(pubId);

  return cls === 'recomm-publish'
    ? 'fa-solid fa-check'
    : cls === 'recomm-review'
    ? 'fa-solid fa-triangle-exclamation'
    : 'fa-solid fa-xmark';
}
 
getRecommLabel(pubId: number): string {
  const cls = this.getRecommClass(pubId);
  return cls === 'recomm-publish' ? 'Publication recommandée'
       : cls === 'recomm-review'  ? 'À examiner attentivement'
       :                            'Publication à rejeter';
}
 
getRecommSub(pubId: number): string {
  const r   = this.iaResults[pubId];
  const s   = r?.score ?? 50;
  const cls = this.getRecommClass(pubId);
  if (cls === 'recomm-publish')
    return `Score IA : ${s}/100 — La publication semble complète et pertinente.`;
  if (cls === 'recomm-review')
    return `Score IA : ${s}/100 — Certains éléments méritent vérification avant décision.`;
  return `Score IA : ${s}/100 — Le contenu analysé présente des insuffisances.`;
}

// ══ Vérifiés → Publications PUBLIEE / total ══
getVerifiesStats() {
  const publiees = this.publications.filter(p => p.statut === 'PUBLIEE').length;
  return this.getPercentage(publiees, this.publications.length);
}

// ══ Actifs → Chercheurs ayant au moins 1 publication ══
getChercheurActifsCount(): number {
  const ids = new Set(this.publications.map(p => p.compteId));
  return this.chercheurs.filter(c => ids.has(c.compte.id)).length;
}

// ══ En attente ══
getEnAttenteStats() {
  const enAttente = this.publications.filter(p => p.statut === 'EN_ATTENTE').length;
  return this.getPercentage(enAttente, this.publications.length);
}
}