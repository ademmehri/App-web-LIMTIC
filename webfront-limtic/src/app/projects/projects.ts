import {
  Component, OnInit, OnDestroy,
  ChangeDetectionStrategy, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule }  from '@angular/common';
import { FormsModule }   from '@angular/forms';
import { Subject, takeUntil, debounceTime, distinctUntilChanged } from 'rxjs';

import { Navbar } from '../navbar/navbar';
import { ProjectService } from '../services/projectservice';


// ── Modèle DTO ──────────────────────────────────────────────────────────────
export interface ProjectDto {
  id?:          number;
  title:        string;
  description:  string;
  startDate:    string;   // ISO date string: "2024-03-15"
  endDate?:     string | null;
  featured:     boolean;
  imageUrl?:    string | null;
  technologies: string;   // ex: "Angular, Spring Boot, PostgreSQL"
  projectUrl?:  string | null;
}

@Component({
  selector: 'app-projects',
  standalone: true,
  imports: [CommonModule, FormsModule, Navbar],
  templateUrl: './projects.html',
  styleUrls: ['./projects.css', './projects-2.css', './projects-3.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Projects implements OnInit, OnDestroy {

  // ── Images par mot-clé technologie ─────────────────────────────────────
  private readonly TECH_IMAGES: Record<string, string> = {
    'angular'        : 'https://picsum.photos/seed/angular-web/400/300',
    'react'          : 'https://picsum.photos/seed/react-ui/400/300',
    'spring'         : 'https://picsum.photos/seed/spring-boot/400/300',
    'python'         : 'https://picsum.photos/seed/python-dev/400/300',
    'nlp'            : 'https://picsum.photos/seed/nlp-sci/400/300',
    'vision'         : 'https://picsum.photos/seed/vision-eye/400/300',
    'cybersécurité'  : 'https://picsum.photos/seed/cyber-net/400/300',
    'cybersecurity'  : 'https://picsum.photos/seed/cyber-net/400/300',
    'machine learning': 'https://picsum.photos/seed/ml-data/400/300',
    'deep learning'  : 'https://picsum.photos/seed/deep-learning/400/300',
    'tensorflow'     : 'https://picsum.photos/seed/tensorflow/400/300',
    'pytorch'        : 'https://picsum.photos/seed/pytorch/400/300',
    'docker'         : 'https://picsum.photos/seed/docker-tech/400/300',
    'kubernetes'     : 'https://picsum.photos/seed/kubernetes/400/300',
    'blockchain'     : 'https://picsum.photos/seed/blockchain/400/300',
    'iot'            : 'https://picsum.photos/seed/iot-device/400/300',
    'data'           : 'https://picsum.photos/seed/data-science/400/300',
    'robotique'      : 'https://picsum.photos/seed/robot-tech/400/300',
    'default'        : 'https://picsum.photos/seed/project-default/400/300',
  };

  private destroy$     = new Subject<void>();
  private searchInput$ = new Subject<string>();

  // ── Données ────────────────────────────────────────────────────────────
  isLoading = true;
  errorMsg: string | null = null;
  all:       ProjectDto[] = [];   // tous les projets (cache local)
  displayed: ProjectDto[] = [];   // projets affichés après filtrage

  // ── Filtres ────────────────────────────────────────────────────────────
  searchQuery  = '';
  statutFiltre = '';   // '' | 'en_cours' | 'termine' | 'featured'

  constructor(
    private svc: ProjectService,
    private cdr: ChangeDetectorRef,
  ) {}

  // =========================================================================
  //  CYCLE DE VIE
  // =========================================================================

  ngOnInit(): void {
    this.charger();

    this.searchInput$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(q => this.appliquerFiltres());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================================
  //  CHARGEMENT
  // =========================================================================

  charger(): void {
    this.isLoading = true;
    this.errorMsg  = null;
    this.svc.getAll()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: projects => {
          this.all       = projects;
          this.displayed = [...projects];
          this.isLoading = false;
          this.appliquerFiltres();
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMsg  = 'Impossible de charger les projets.';
          this.isLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  // =========================================================================
  //  FILTRES
  // =========================================================================

  onSearchInput(): void {
    this.searchInput$.next(this.searchQuery);
  }

  onSearchSubmit(): void {
    this.appliquerFiltres();
  }

  onStatutChange(): void {
    this.appliquerFiltres();
  }

  private appliquerFiltres(): void {
    let result = [...this.all];

    // Filtre recherche textuelle
    const q = this.searchQuery.trim().toLowerCase();
    if (q.length >= 2) {
      result = result.filter(p =>
        p.title.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q) ||
        (p.technologies ?? '').toLowerCase().includes(q),
      );
    }

    // Filtre statut
    const today = new Date();
    if (this.statutFiltre === 'en_cours') {
      result = result.filter(p => this.isEnCours(p));
    } else if (this.statutFiltre === 'termine') {
      result = result.filter(p => !this.isEnCours(p));
    } else if (this.statutFiltre === 'featured') {
      result = result.filter(p => p.featured);
    }

    this.displayed = result;
    this.cdr.markForCheck();
  }

  reinitialiser(): void {
    this.searchQuery  = '';
    this.statutFiltre = '';
    this.displayed    = [...this.all];
    this.cdr.markForCheck();
  }

  // =========================================================================
  //  HELPERS
  // =========================================================================

  get hasFiltre(): boolean {
    return this.searchQuery.trim() !== '' || this.statutFiltre !== '';
  }

  trackById(_: number, p: ProjectDto): number {
    return p.id ?? 0;
  }

  isEnCours(p: ProjectDto): boolean {
    if (!p.endDate) return true;
    return new Date(p.endDate) >= new Date();
  }

  /** Retourne la liste des technologies comme tableau */
  getTechs(p: ProjectDto): string[] {
    if (!p.technologies) return [];
    return p.technologies.split(/[,;]+/).map(t => t.trim()).filter(Boolean);
  }

  /** Première technologie pour le hashtag */
  getFirstTech(p: ProjectDto): string {
    return this.getTechs(p)[0] ?? '';
  }

  /** Image du projet : imageUrl fournie > fallback par technologie > picsum */
  getProjectImage(p: ProjectDto): string {
    if (p.imageUrl) return p.imageUrl;

    const techs = this.getTechs(p).map(t => t.toLowerCase());
    for (const tech of techs) {
      const key = Object.keys(this.TECH_IMAGES).find(k => tech.includes(k));
      if (key) return this.TECH_IMAGES[key];
    }

    const titleLower = (p.title ?? '').toLowerCase();
    const keyFromTitle = Object.keys(this.TECH_IMAGES).find(k => titleLower.includes(k));
    if (keyFromTitle) return this.TECH_IMAGES[keyFromTitle];

    return `https://picsum.photos/seed/proj-${p.id ?? 0}/400/300`;
  }

  /** Formate une date ISO en "MMM YYYY" */
  formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
  }
}