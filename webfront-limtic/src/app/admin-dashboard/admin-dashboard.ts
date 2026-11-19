import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, of } from 'rxjs';

import { AdminStore } from '../admin/core/admin-store.service';
import { Compte, CompteCreation, ROLE_LABEL, Role } from '../models/compte.model';
import { Domaine } from '../models/domain.model';
import { Chercheur } from '../models/moderator.model';
import { PublicationResponse, StatutPublication } from '../models/publication.model';
import { AdminService } from '../services/admin-service';
import { PublicationService } from '../services/publication-service';
import { Icon } from '../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../shared/toast/toast.service';

export type LegacySection = 'chercheurs' | 'publications' | 'axes' | 'comptes';

interface IaResult {
  motsCles?: string[];
  resume?: string;
  classification?: string;
  explication?: string;
  recommandations?: string[];
  score?: number;
}

interface Confirmation {
  title: string;
  message: string;
  action: () => Observable<unknown>;
  success: string;
}

const STATUS_LABEL: Record<StatutPublication, string> = { EN_ATTENTE: 'En attente', PUBLIEE: 'Validée', REJETEE: 'Rejetée' };
const STATUS_TONE: Record<StatutPublication, string> = { EN_ATTENTE: 'warning', PUBLIEE: 'success', REJETEE: 'danger' };
const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Écrans Chercheurs, Publications, Axes de recherche et Comptes de l'ancien tableau
 * de bord, affichés dans l'espace d'administration en attendant leur remplacement
 * par le `data-table` (parties 1 et 2). La section vient des données de route.
 */
@Component({
  selector: 'app-admin-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, Icon],
  templateUrl: './admin-dashboard.html',
  styleUrls: ['./admin-dashboard.css', './admin-dashboard-ia.css'],
})
export class AdminDashboard {
  private readonly admin = inject(AdminService);
  private readonly ia = inject(PublicationService);
  private readonly store = inject(AdminStore);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  protected readonly section: LegacySection = this.route.snapshot.data['legacySection'] ?? 'chercheurs';
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly statusTone = STATUS_TONE;

  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);

  protected readonly chercheurs = signal<Chercheur[]>([]);
  protected readonly publications = signal<PublicationResponse[]>([]);
  protected readonly axes = signal<Domaine[]>([]);
  protected readonly comptes = signal<Compte[]>([]);

  protected readonly search = signal('');
  protected readonly filterAxe = signal('');
  protected readonly filterStatut = signal<StatutPublication | ''>('');
  protected readonly filterRole = signal<Role | ''>('');

  protected readonly iaResults = signal<Record<number, IaResult>>({});
  protected readonly iaLoading = signal<Record<number, 'analyser' | 'classifier' | 'resumer' | null>>({});

  protected readonly confirmation = signal<Confirmation | null>(null);
  protected readonly rejectTarget = signal<PublicationResponse | null>(null);
  protected rejectMotif = '';
  protected readonly rejectTouched = signal(false);

  protected readonly modalOpen = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected chercheurForm = this.blankChercheur();
  protected publicationForm = this.blankPublication();
  protected axeForm = { nom: '', description: '' };
  protected compteForm = this.blankCompte();
  private compteInitial: { role: Role; actif: boolean } | null = null;
  protected motCleInput = '';
  protected fichierPdf: File | null = null;
  protected errorMsgPdf: string | null = null;

  protected readonly filteredChercheurs = computed(() => {
    const q = norm(this.search().trim());
    const axe = this.filterAxe();
    return this.chercheurs().filter(c => {
      const text = norm([this.fullName(c), c.compte?.email, c.telephone, c.institution, ...(c.domaines ?? []).map(d => d.nom)].join(' '));
      return (!q || text.includes(q)) && (!axe || c.domaines?.some(d => d.nom === axe));
    });
  });

  protected readonly filteredPublications = computed(() => {
    const q = norm(this.search().trim());
    const statut = this.filterStatut();
    return this.publications().filter(p => {
      const text = norm([p.titre, p.resume, p.doi, p.compteNom, p.comptePrenom, String(p.anneePublication), ...(p.motsCles ?? [])].join(' '));
      return (!q || text.includes(q)) && (!statut || p.statut === statut);
    });
  });

  protected readonly filteredAxes = computed(() => {
    const q = norm(this.search().trim());
    return this.axes().filter(d => !q || norm(`${d.nom} ${d.description ?? ''}`).includes(q));
  });

  protected readonly filteredComptes = computed(() => {
    const q = norm(this.search().trim());
    const role = this.filterRole();
    return this.comptes().filter(c => (!q || norm(`${c.email} ${c.nom} ${c.prenom}`).includes(q)) && (!role || c.role === role));
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.search.set(params.get('q') ?? '');
      const statut = params.get('statut');
      if (statut === 'EN_ATTENTE' || statut === 'PUBLIEE' || statut === 'REJETEE') this.filterStatut.set(statut);
    });
    this.reload();
  }

  protected reload(): void {
    const safe = <T>(o: Observable<T[]>) => o.pipe(catchError(() => of(null)));
    forkJoin({
      chercheurs: safe<Chercheur>(this.admin.getChercheurs()),
      publications: safe<PublicationResponse>(this.admin.getPublications()),
      axes: safe<Domaine>(this.admin.getDomaines()),
      comptes: safe<Compte>(this.admin.getComptes()),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(r => {
      this.chercheurs.set(r.chercheurs ?? []);
      this.publications.set(r.publications ?? []);
      this.axes.set(r.axes ?? []);
      this.comptes.set(r.comptes ?? []);
      const needed = { chercheurs: r.chercheurs, publications: r.publications, axes: r.axes, comptes: r.comptes }[this.section];
      this.loadError.set(needed === null);
      this.loading.set(false);
    });
  }

  private afterChange(message: string): void {
    this.toast.success(message);
    this.reload();
    this.store.loadPublications().subscribe();
  }

  private fail(fallback: string): (err: unknown) => void {
    return err => {
      this.saving.set(false);
      this.toast.error(httpErrorMessage(err, fallback));
    };
  }

  // ── Modale ─────────────────────────────────────────────────────────
  protected openModal(item?: Chercheur | PublicationResponse | Domaine | Compte): void {
    this.editingId.set(item?.id ?? null);
    this.motCleInput = '';
    this.fichierPdf = null;
    this.errorMsgPdf = null;
    switch (this.section) {
      case 'chercheurs': {
        const c = item as Chercheur | undefined;
        this.chercheurForm = c
          ? { nom: c.compte?.nom ?? '', prenom: c.compte?.prenom ?? '', email: c.compte?.email ?? '', motDePasse: '',
              telephone: c.telephone ?? '', institution: c.institution ?? '', domaines: c.domaines?.map(d => d.id) ?? [] }
          : this.blankChercheur();
        break;
      }
      case 'publications': {
        const p = item as PublicationResponse | undefined;
        this.publicationForm = p
          ? { titre: p.titre, resume: p.resume ?? '', doi: p.doi ?? '', anneePublication: p.anneePublication,
              chercheurId: p.compteId ?? 0, motsCles: [...(p.motsCles ?? [])] }
          : this.blankPublication();
        break;
      }
      case 'axes': {
        const d = item as Domaine | undefined;
        this.axeForm = { nom: d?.nom ?? '', description: d?.description ?? '' };
        break;
      }
      case 'comptes': {
        const c = item as Compte | undefined;
        this.compteForm = c ? { email: c.email, motDePasse: '', nom: c.nom, prenom: c.prenom, role: c.role, actif: c.actif !== false } : this.blankCompte();
        this.compteInitial = c ? { role: c.role, actif: c.actif !== false } : null;
        break;
      }
    }
    this.modalOpen.set(true);
  }

  protected closeModal(): void {
    this.modalOpen.set(false);
    this.editingId.set(null);
  }

  protected save(): void {
    const id = this.editingId();
    const done = (msg: string) => () => { this.saving.set(false); this.closeModal(); this.afterChange(msg); };
    this.saving.set(true);
    switch (this.section) {
      case 'chercheurs': {
        const f = this.chercheurForm;
        if (id) {
          this.admin.updateChercheur(id, { nom: f.nom, prenom: f.prenom, telephone: f.telephone, institution: f.institution, domaineIds: f.domaines })
            .subscribe({ next: done('Chercheur mis à jour.'), error: this.fail('La mise à jour du chercheur a échoué.') });
        } else {
          if (!f.nom.trim() || !f.prenom.trim() || !f.email.trim() || f.motDePasse.length < 8 || !f.telephone.trim() || !f.institution.trim() || !f.domaines.length) {
            this.saving.set(false);
            this.toast.error('Complétez tous les champs (mot de passe : 8 caractères minimum) et choisissez au moins un axe.');
            return;
          }
          this.admin.createChercheur({ ...f, domaineIds: f.domaines })
            .subscribe({ next: done('Chercheur ajouté.'), error: this.fail('La création du chercheur a échoué.') });
        }
        return;
      }
      case 'publications': {
        const f = this.publicationForm;
        const form = new FormData();
        form.append('titre', f.titre);
        form.append('resume', f.resume);
        if (f.doi) form.append('doi', f.doi);
        form.append('anneePublication', String(f.anneePublication));
        f.motsCles.forEach(mc => form.append('motsCles', mc));
        if (f.chercheurId > 0) form.append('compteId', String(f.chercheurId));
        if (this.fichierPdf) form.append('fichierPdf', this.fichierPdf);
        const req = id ? this.admin.updatePublication(id, form) : this.admin.createPublication(form);
        req.subscribe({ next: done(id ? 'Publication mise à jour.' : 'Publication ajoutée.'), error: this.fail('L’enregistrement de la publication a échoué.') });
        return;
      }
      case 'axes': {
        const req = id ? this.admin.updateDomaine(id, this.axeForm) : this.admin.createDomaine(this.axeForm);
        req.subscribe({ next: done(id ? 'Axe de recherche mis à jour.' : 'Axe de recherche ajouté.'), error: this.fail('L’enregistrement de l’axe a échoué.') });
        return;
      }
      case 'comptes': {
        const f = this.compteForm;
        if (!id) {
          const body: CompteCreation = { nom: f.nom, prenom: f.prenom, email: f.email, motDePasse: f.motDePasse, role: f.role };
          this.admin.createCompte(body).subscribe({ next: done('Compte créé.'), error: this.fail('La création du compte a échoué.') });
          return;
        }
        const calls: Observable<unknown>[] = [];
        if (this.compteInitial && f.role !== this.compteInitial.role) calls.push(this.admin.changerRoleCompte(id, f.role));
        if (this.compteInitial && f.actif !== this.compteInitial.actif) calls.push(this.admin.activerCompte(id, f.actif));
        if (!calls.length) { this.saving.set(false); this.closeModal(); return; }
        forkJoin(calls).subscribe({ next: done('Compte mis à jour.'), error: this.fail('La mise à jour du compte a échoué.') });
        return;
      }
    }
  }

  // ── Suppressions (confirmation) ────────────────────────────────────
  protected askDelete(item: Chercheur | PublicationResponse | Domaine | Compte): void {
    const map: Record<LegacySection, () => Confirmation> = {
      chercheurs: () => ({ title: 'Supprimer ce chercheur ?', message: `${this.fullName(item as Chercheur)} et son compte seront supprimés.`,
        action: () => this.admin.deleteChercheur(item.id), success: 'Chercheur supprimé.' }),
      publications: () => ({ title: 'Supprimer cette publication ?', message: `« ${(item as PublicationResponse).titre} » sera définitivement supprimée.`,
        action: () => this.admin.deletePublication(item.id), success: 'Publication supprimée.' }),
      axes: () => ({ title: 'Supprimer cet axe de recherche ?', message: `L’axe « ${(item as Domaine).nom} » sera retiré des fiches qui y sont rattachées.`,
        action: () => this.admin.deleteDomaine(item.id), success: 'Axe de recherche supprimé.' }),
      comptes: () => ({ title: 'Supprimer ce compte ?', message: `Le compte ${(item as Compte).email} ne pourra plus se connecter.`,
        action: () => this.admin.deleteCompte(item.id), success: 'Compte supprimé.' }),
    };
    this.confirmation.set(map[this.section]());
  }

  protected confirm(): void {
    const c = this.confirmation();
    if (!c) return;
    this.saving.set(true);
    c.action().subscribe({
      next: () => { this.saving.set(false); this.confirmation.set(null); this.afterChange(c.success); },
      error: this.fail('La suppression a échoué.'),
    });
  }

  // ── Validation des publications ────────────────────────────────────
  protected accept(p: PublicationResponse): void {
    this.store.setStatus(p.id, 'PUBLIEE').subscribe({
      next: () => {
        this.reload();
        this.toast.success(`Publication validée : « ${p.titre} ».`, {
          label: 'Annuler',
          run: () => this.store.setStatus(p.id, 'EN_ATTENTE').subscribe({ next: () => this.reload(), error: this.fail('Impossible d’annuler.') }),
        });
      },
      error: this.fail('La validation a échoué.'),
    });
  }

  protected askReject(p: PublicationResponse): void {
    this.rejectMotif = '';
    this.rejectTouched.set(false);
    this.rejectTarget.set(p);
  }

  protected confirmReject(): void {
    const p = this.rejectTarget();
    this.rejectTouched.set(true);
    if (!p || this.rejectMotif.trim().length < 10) return;
    this.saving.set(true);
    this.store.setStatus(p.id, 'REJETEE', this.rejectMotif.trim()).subscribe({
      next: () => { this.saving.set(false); this.rejectTarget.set(null); this.afterChange(`Publication rejetée : « ${p.titre} ».`); },
      error: this.fail('Le rejet a échoué.'),
    });
  }

  // ── Mots-clés et PDF ───────────────────────────────────────────────
  protected addKeyword(): void {
    const mc = this.motCleInput.trim();
    const list = this.publicationForm.motsCles;
    if (mc && !list.includes(mc) && list.length < 10) list.push(mc);
    this.motCleInput = '';
  }

  protected onKeywordKey(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); this.addKeyword(); }
  }

  protected removeKeyword(mc: string): void {
    this.publicationForm.motsCles = this.publicationForm.motsCles.filter(m => m !== mc);
  }

  protected onFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!file) return;
    if (file.type !== 'application/pdf') { this.errorMsgPdf = 'Seuls les fichiers PDF sont acceptés.'; return; }
    if (file.size > 20 * 1024 * 1024) { this.errorMsgPdf = 'Le fichier ne doit pas dépasser 20 Mo.'; return; }
    this.fichierPdf = file;
    this.errorMsgPdf = null;
  }

  protected toggleAxe(id: number, checked: boolean): void {
    const list = this.chercheurForm.domaines;
    this.chercheurForm.domaines = checked ? [...list, id] : list.filter(x => x !== id);
  }

  // ── Analyse IA (inchangée) ─────────────────────────────────────────
  protected iaAnalyser(p: PublicationResponse): void {
    this.runIa(p.id, 'analyser', this.ia.analyser([p.titre, p.resume, ...(p.motsCles ?? [])].join(' ')), res => ({
      motsCles: res.motsCles, resume: res.resume, classification: res.classification,
      recommandations: res.recommandations, score: this.score(res),
    }), 'L’analyse IA a échoué.');
  }

  protected iaClassifier(p: PublicationResponse): void {
    this.runIa(p.id, 'classifier', this.ia.classifier([p.titre, p.resume].join(' ')), res => ({
      ...(this.iaResults()[p.id] ?? {}), classification: res.categorie, explication: res.explication,
    }), 'La classification a échoué.');
  }

  protected iaResumer(p: PublicationResponse): void {
    this.runIa(p.id, 'resumer', this.ia.resumerParId(p.id), res => ({ ...(this.iaResults()[p.id] ?? {}), resume: res.resume }), 'Le résumé IA a échoué.');
  }

  protected closeIa(id: number): void {
    this.iaResults.update(r => { const next = { ...r }; delete next[id]; return next; });
  }

  private runIa<T>(id: number, kind: 'analyser' | 'classifier' | 'resumer', call: Observable<T>, toResult: (res: T) => IaResult, error: string): void {
    this.iaLoading.update(l => ({ ...l, [id]: kind }));
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        this.iaResults.update(r => ({ ...r, [id]: toResult(res) }));
        this.iaLoading.update(l => ({ ...l, [id]: null }));
      },
      error: err => {
        this.iaLoading.update(l => ({ ...l, [id]: null }));
        this.toast.error(httpErrorMessage(err, error));
      },
    });
  }

  /** Score de recommandation 0–100 (règles reprises à l'identique). */
  private score(res: { motsCles?: string[]; resume?: string; classification?: string; recommandations?: string[] }): number {
    let score = 50;
    if ((res.motsCles?.length ?? 0) >= 3) score += 15;
    if ((res.resume?.length ?? 0) > 100) score += 15;
    if (res.classification) score += 10;
    const text = [...(res.recommandations ?? []), res.resume ?? ''].join(' ').toLowerCase();
    ['insuffisant', 'incomplet', 'manque', 'faible', 'rejeté', 'incorrect'].forEach(w => { if (text.includes(w)) score -= 12; });
    ['excellent', 'pertinent', 'complet', 'rigoureux', 'publier', 'recommandé'].forEach(w => { if (text.includes(w)) score += 8; });
    return Math.max(0, Math.min(100, score));
  }

  protected recommendation(id: number): { tone: 'publish' | 'review' | 'reject'; label: string; sub: string } {
    const s = this.iaResults()[id]?.score ?? 50;
    if (s >= 75) return { tone: 'publish', label: 'Publication recommandée', sub: `Score IA : ${s}/100 — la publication semble complète et pertinente.` };
    if (s >= 45) return { tone: 'review', label: 'À examiner attentivement', sub: `Score IA : ${s}/100 — certains éléments méritent vérification avant décision.` };
    return { tone: 'reject', label: 'Publication à rejeter', sub: `Score IA : ${s}/100 — le contenu analysé présente des insuffisances.` };
  }

  // ── Utilitaires ────────────────────────────────────────────────────
  protected fullName(c: Chercheur): string {
    return `${c.compte?.prenom ?? ''} ${c.compte?.nom ?? ''}`.trim();
  }

  private blankChercheur() {
    return { nom: '', prenom: '', email: '', motDePasse: '', telephone: '', institution: '', domaines: [] as number[] };
  }

  private blankPublication() {
    return { titre: '', resume: '', doi: '', anneePublication: new Date().getFullYear(), chercheurId: 0, motsCles: [] as string[] };
  }

  private blankCompte() {
    return { email: '', motDePasse: '', nom: '', prenom: '', role: 'ROLE_UTILISATEUR' as Role, actif: true };
  }
}
