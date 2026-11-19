import {
  Component, OnInit, OnDestroy, OnChanges,
  ViewEncapsulation, ChangeDetectionStrategy, ChangeDetectorRef,
  Output, EventEmitter, Input, SimpleChanges, inject,
} from '@angular/core';
import { CommonModule }       from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule }        from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';

import { PublicationResponse, StatutPublication } from '../models/publication.model';
import { PublicationService } from '../services/publication-service';
import { Icon } from '../shared/icon/icon';

type Filtre = 'TOUS' | StatutPublication;

@Component({
  selector: 'app-mes-publications',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, Icon],
  templateUrl: './mes-publications.html',
  styleUrls: ['./mes-publications.css', './mes-publications-2.css', './mes-publications-3.css', './mes-publications-4.css'],
  encapsulation:   ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MesPublications implements OnInit, OnDestroy, OnChanges {

  @Output() fermer = new EventEmitter<void>();
  @Output() soumettre = new EventEmitter<void>();
  private readonly route = inject(ActivatedRoute, { optional: true });
  @Input()  refreshTrigger = 0;

  private destroy$ = new Subject<void>();

  isLoading  = true;
  errorMsg: string | null = null;
  allPubs:   PublicationResponse[] = [];
  displayed: PublicationResponse[] = [];

  filtreActif: Filtre = 'TOUS';
  recherche   = '';
  anneeFiltre = '';
  triColonne  = 'dateCreation';
  triDesc     = true;

  readonly filtres: { label: string; value: Filtre; color: string }[] = [
    { label: 'Toutes',     value: 'TOUS',       color: '' },
    { label: 'Publiées',   value: 'PUBLIEE',    color: 'green' },
    { label: 'En attente', value: 'EN_ATTENTE', color: 'orange' },
    { label: 'Rejetées',   value: 'REJETEE',    color: 'red' },
  ];

  pubASupprimer: PublicationResponse | null = null;
  supprimEnCours = false;

  constructor(
    private svc: PublicationService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.recherche = this.route?.snapshot.queryParamMap.get('q') ?? '';
    this.charger();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['refreshTrigger'] && !changes['refreshTrigger'].firstChange) {
      this.charger();
    }
  }

  // ── Load ─────────────────────────────────────────────────────
  charger(): void {
    this.isLoading = true;
    this.errorMsg  = null;

    this.svc.mesPublications()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (pubs) => {
          // ── SANITIZE : éviter les crashs sur valeurs null du backend ──
          this.allPubs = (pubs ?? []).map(p => this.sanitize(p));
          this.isLoading = false;
          this.appliquerFiltres();
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.isLoading = false;
          this.errorMsg  = this.parseErr(err);
          this.cdr.markForCheck();
        },
      });
  }

  /**
   * Remplace toutes les valeurs null/undefined par des valeurs par défaut
   * pour éviter que Angular plante sur un seul élément et bloque tout le tableau.
   */
  private sanitize(p: any): PublicationResponse {
    return {
      ...p,
      id              : p?.id              ?? 0,
      titre           : p?.titre           ?? '(Sans titre)',
      resume          : p?.resume          ?? '',
      doi             : p?.doi             ?? '',
      anneePublication: p?.anneePublication ?? 0,
      statut          : p?.statut          ?? 'EN_ATTENTE',
      motsCles        : Array.isArray(p?.motsCles) ? p.motsCles.filter(Boolean) : [],
      nomFichierPdf   : p?.nomFichierPdf   ?? null,
      dateCreation    : p?.dateCreation    ?? new Date().toISOString(),
      compteNom       : p?.compteNom       ?? '',
      comptePrenom    : p?.comptePrenom    ?? '',
    };
  }

  // ── Filters ───────────────────────────────────────────────────
  setFiltre(f: Filtre): void { this.filtreActif = f; this.appliquerFiltres(); }
  onRecherche(): void        { this.appliquerFiltres(); }
  onAnnee(): void            { this.appliquerFiltres(); }

  trier(col: string): void {
    this.triDesc    = this.triColonne === col ? !this.triDesc : true;
    this.triColonne = col;
    this.appliquerFiltres();
  }

  private appliquerFiltres(): void {
    let result = [...this.allPubs];

    // Statut
    if (this.filtreActif !== 'TOUS') {
      result = result.filter(p => p.statut === this.filtreActif);
    }

    // Recherche texte — sécurisé contre null
    const q = (this.recherche ?? '').trim().toLowerCase();
    if (q) {
      result = result.filter(p =>
        (p.titre  ?? '').toLowerCase().includes(q) ||
        (p.resume ?? '').toLowerCase().includes(q) ||
        (p.doi    ?? '').toLowerCase().includes(q) ||
        (p.motsCles ?? []).some(mc => (mc ?? '').toLowerCase().includes(q))
      );
    }

    // Année
    if (this.anneeFiltre) {
      result = result.filter(p => p.anneePublication === +this.anneeFiltre);
    }

    // Tri — sécurisé contre null
    result.sort((a, b) => {
      let va: any = (a as any)[this.triColonne] ?? '';
      let vb: any = (b as any)[this.triColonne] ?? '';
      if (typeof va === 'string') va = va.toLowerCase();
      if (typeof vb === 'string') vb = vb.toLowerCase();
      if (va < vb) return this.triDesc ? 1 : -1;
      if (va > vb) return this.triDesc ? -1 : 1;
      return 0;
    });

    this.displayed = result;
    this.cdr.markForCheck();
  }

  // ── Counts ────────────────────────────────────────────────────
  countByStatut(s: Filtre): number {
    if (s === 'TOUS') return this.allPubs.length;
    return this.allPubs.filter(p => p.statut === s).length;
  }

  // ── Delete ────────────────────────────────────────────────────
  demanderSuppression(pub: PublicationResponse): void {
    this.pubASupprimer = pub;
    this.cdr.markForCheck();
  }

  annulerSuppression(): void {
    this.pubASupprimer = null;
    this.cdr.markForCheck();
  }

  confirmerSuppression(): void {
    if (!this.pubASupprimer) return;
    this.supprimEnCours = true;

    this.svc.supprimer(this.pubASupprimer.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.allPubs        = this.allPubs.filter(p => p.id !== this.pubASupprimer!.id);
          this.pubASupprimer  = null;
          this.supprimEnCours = false;
          this.appliquerFiltres();
          this.cdr.markForCheck();
        },
        error: () => {
          this.supprimEnCours = false;
          this.pubASupprimer  = null;
          this.cdr.markForCheck();
        },
      });
  }

  // ── PDF ───────────────────────────────────────────────────────
  getPdfUrl(id: number): string { return this.svc.getPdfUrl(id); }

  // ── Helpers ───────────────────────────────────────────────────
  statutClass(s: string): string {
    return ({ PUBLIEE: 'publiee', EN_ATTENTE: 'attente', REJETEE: 'rejetee' } as any)[s ?? ''] ?? '';
  }

  statutLabel(s: string): string {
    return ({ PUBLIEE: 'Publiée', EN_ATTENTE: 'En attente', REJETEE: 'Rejetée' } as any)[s ?? ''] ?? (s ?? '—');
  }

  get annees(): number[] {
    const set = new Set(this.allPubs.map(p => p.anneePublication).filter(Boolean));
    return Array.from(set).sort((a, b) => b - a);
  }

  triIcon(col: string): string {
    if (this.triColonne !== col) return '↕';
    return this.triDesc ? '↓' : '↑';
  }

  private parseErr(err: any): string {
    if (err?.status === 401) return 'Session expirée. Veuillez vous reconnecter.';
    if (err?.status === 0)   return 'Impossible de contacter le serveur.';
    return 'Erreur lors du chargement des publications.';
  }
}