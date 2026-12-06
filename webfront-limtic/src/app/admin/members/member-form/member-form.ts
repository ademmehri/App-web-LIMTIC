import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';

import { Cadre, CadreInput, CadreStatut, CADRE_GRADES } from '../../../models/cadre.model';
import { Domaine } from '../../../models/domain.model';
import { Chercheur } from '../../../models/moderator.model';
import { ResearchAxis } from '../../../models/researcher.model';
import { AdminStudent, StudentInput, ValidationStatus, isDoctorant } from '../../../models/student.model';
import { AdminService, ChercheurCreation, ChercheurUpdate } from '../../../services/admin-service';
import { Etablissement, EtablissementService } from '../../../services/etablissement.service';
import { MemberCinService, cinToSend, isMaskedCin } from '../../../services/member-cin.service';
import { Icon } from '../../../shared/icon/icon';
import { Avatar } from '../../ui/avatar/avatar';
import { PersonPicker, PickOption } from '../../ui/person-picker/person-picker';

export type MemberKind = 'doctorants' | 'masteriens' | 'cadres' | 'chercheurs';

export type MemberSave =
  | { kind: 'doctorants' | 'masteriens'; input: StudentInput; photo: File | null }
  | { kind: 'cadres'; input: CadreInput; photo: File | null }
  | { kind: 'chercheurs'; creation: ChercheurCreation | null; update: ChercheurUpdate; photo: File | null };

interface Value {
  prenom: string; nom: string; email: string; cin: string;
  sujet: string; directeurs: string[]; coEncadrants: string[]; etablissement: string;
  dateInscription: string; axe: string; promotion: string; validation: ValidationStatus;
  grade: string; dateRecrutement: string; statut: CadreStatut;
  telephone: string; institution: string; motDePasse: string; domaines: number[];
  dateEntree: string; etablissementId: string;
}

type Key = keyof Value;

const SCHOOL = 'ISI, Université de Tunis El Manar';
const DATE = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const MAX_PHOTO = 2 * 1024 * 1024;

function blank(): Value {
  return {
    prenom: '', nom: '', email: '', cin: '', sujet: '', directeurs: [], coEncadrants: [], etablissement: SCHOOL,
    dateInscription: '', axe: '', promotion: '', validation: 'BROUILLON', grade: '', dateRecrutement: '', statut: 'ACTIF',
    telephone: '', institution: SCHOOL, motDePasse: '', domaines: [], dateEntree: '', etablissementId: '',
  };
}

/** Années écoulées depuis une date (AAAA-MM-JJ), au jour près. */
export function yearsSince(iso: string, now = new Date()): number {
  const d = new Date(`${iso}T00:00:00`);
  let y = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) y--;
  return Math.max(0, y);
}

/** Promotion universitaire (année commençant en septembre) d'une date d'inscription. */
export function promotionOf(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  const start = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}-${start + 1}`;
}

/** Formulaire d'ajout et de modification d'un membre (doctorant, mastérien, cadre, chercheur). */
@Component({
  selector: 'app-member-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, PersonPicker],
  templateUrl: './member-form.html',
  styleUrls: ['./member-form.css'],
})
export class MemberForm implements OnInit, OnDestroy {
  readonly formId = input.required<string>();
  readonly kind = input.required<MemberKind>();
  readonly student = input<AdminStudent | null>(null);
  readonly cadre = input<Cadre | null>(null);
  readonly chercheur = input<Chercheur | null>(null);
  readonly people = input<PickOption[]>([]);
  readonly axes = input<ResearchAxis[]>([]);
  readonly domaines = input<Domaine[]>([]);
  readonly showCin = input(false);

  readonly save = output<MemberSave>();
  readonly dirtyChange = output<boolean>();

  protected readonly grades = CADRE_GRADES;
  protected readonly v = signal<Value>(blank());
  private initial = JSON.stringify(blank());
  protected readonly touched = signal<ReadonlySet<Key>>(new Set());
  protected readonly submitted = signal(false);
  protected readonly photo = signal<File | null>(null);
  protected readonly photoUrl = signal<string | null>(null);
  protected readonly photoError = signal<string | null>(null);

  /** CIN : la fiche n'en connaît que la forme masquée ; « Afficher » le demande au back (consultation journalisée). */
  private readonly cinApi = inject(MemberCinService);
  protected readonly cinMasked = computed(() => isMaskedCin(this.v().cin));
  protected readonly cinClear = signal<string | null>(null);
  protected readonly cinError = signal<string | null>(null);

  /** Chercheur : référentiels pour les colonnes du rapport F3 (établissement, grades connus). */
  private readonly adminApi = inject(AdminService);
  private readonly etabApi = inject(EtablissementService);
  protected readonly etablissements = signal<Etablissement[]>([]);
  protected readonly knownGrades = signal<string[]>([]);
  protected readonly cinOnFile = computed(() => !!this.chercheur()?.cinRenseigne);
  /** Champs que le back exige pour soumettre ou valider la fiche (WorkflowService.champsManquants). */
  protected readonly missingForValidation = computed(() => {
    if (this.kind() !== 'chercheurs') return [];
    const v = this.v();
    const m: string[] = [];
    if (!v.cin && !this.cinOnFile()) m.push('CIN');
    if (!v.grade.trim()) m.push('grade');
    if (!v.etablissementId) m.push('établissement');
    if (!v.dateEntree) m.push('date d’entrée');
    return m;
  });

  protected readonly isStudent = computed(() => this.kind() === 'doctorants' || this.kind() === 'masteriens');
  protected readonly isNew = computed(() => !this.student() && !this.cadre() && !this.chercheur());
  protected readonly supervisorLabel = computed(() => (this.kind() === 'doctorants' ? 'Directeur(s) de thèse' : 'Encadrant'));
  protected readonly today = new Date().toISOString().slice(0, 10);

  protected readonly errors = computed<Partial<Record<Key, string>>>(() => {
    const v = this.v();
    const k = this.kind();
    const e: Partial<Record<Key, string>> = {};
    if (!v.prenom.trim()) e.prenom = 'Indiquez le prénom.';
    if (!v.nom.trim()) e.nom = 'Indiquez le nom.';
    if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) e.email = 'Adresse e-mail invalide.';
    if (v.cin && !isMaskedCin(v.cin) && !/^\d{8}$/.test(v.cin)) e.cin = 'Le CIN comporte 8 chiffres.';
    if (this.isStudent()) {
      if (!v.sujet.trim()) e.sujet = `Indiquez le sujet ${k === 'doctorants' ? 'de thèse' : 'du mémoire'}.`;
      if (!v.directeurs.length) e.directeurs = k === 'doctorants' ? 'Choisissez au moins un directeur.' : 'Choisissez l’encadrant.';
      if (!v.dateInscription) e.dateInscription = 'Indiquez la date d’inscription.';
      else if (v.dateInscription > this.today) e.dateInscription = 'La date d’inscription ne peut pas être dans le futur.';
      if (k === 'masteriens' && v.promotion && !/^\d{4}-\d{4}$/.test(v.promotion)) e.promotion = 'Format attendu : 2025-2026.';
    }
    if (k === 'cadres') {
      if (!v.grade) e.grade = 'Choisissez le grade.';
      if (!v.dateRecrutement) e.dateRecrutement = 'Indiquez la date de recrutement.';
    }
    if (k === 'chercheurs') {
      if (this.isNew() && !v.email) e.email = 'Indiquez l’adresse e-mail (identifiant de connexion).';
      if (this.isNew() && v.motDePasse.length < 8) e.motDePasse = '8 caractères minimum.';
      if (!v.telephone.trim()) e.telephone = 'Indiquez le téléphone.';
      if (!v.institution.trim()) e.institution = 'Indiquez l’institution.';
      if (!v.domaines.length) e.domaines = 'Choisissez au moins un axe de recherche.';
    }
    return e;
  });
  protected readonly errorCount = computed(() => Object.keys(this.errors()).length);

  /** « Inscrit depuis le 12/10/2022, soit 3e année de thèse ». */
  protected readonly summary = computed(() => {
    const v = this.v();
    const k = this.kind();
    const genre = this.student()?.genre;
    const verb = (f: string, m: string, n: string) => (genre === 'F' ? f : genre === 'M' ? m : n);
    if (this.isStudent() && v.dateInscription && v.dateInscription <= this.today) {
      const date = DATE.format(new Date(`${v.dateInscription}T00:00:00`));
      const lead = verb(`Inscrite depuis le ${date}`, `Inscrit depuis le ${date}`, `Inscription le ${date}`);
      if (k === 'doctorants') {
        const year = yearsSince(v.dateInscription) + 1;
        return `${lead}, soit ${genre ? '' : 'la '}${year}${year === 1 ? 're' : 'e'} année de thèse.`;
      }
      return `${lead}, promotion ${v.promotion || promotionOf(v.dateInscription)}.`;
    }
    if (k === 'cadres' && v.dateRecrutement && v.dateRecrutement <= this.today) {
      const n = yearsSince(v.dateRecrutement);
      return `Au laboratoire depuis le ${DATE.format(new Date(`${v.dateRecrutement}T00:00:00`))}, soit ${n < 1 ? 'moins d’un an' : `${n} an${n > 1 ? 's' : ''}`} d’ancienneté.`;
    }
    return '';
  });

  constructor() {
    effect(() => this.dirtyChange.emit(JSON.stringify(this.v()) !== this.initial || this.photo() !== null));
  }

  protected revealCin(): void {
    if (this.cinClear()) { this.cinClear.set(null); return; }
    const id = this.student()?.id ?? this.cadre()?.id;
    const kind = this.kind();
    if (id == null || kind === 'chercheurs') return;
    this.cinError.set(null);
    this.cinApi.reveal(kind, id).subscribe({
      next: cin => this.cinClear.set(cin),
      error: () => this.cinError.set('Le CIN n’a pas pu être affiché.'),
    });
  }

  /** « Modifier » : champ vide, saisie d'un nouveau CIN ; sans saisie, le back conserve l'ancien. */
  protected editCin(): void {
    this.cinClear.set(null);
    this.set('cin', '');
  }

  ngOnInit(): void {
    const v = blank();
    const s = this.student();
    const c = this.cadre();
    const r = this.chercheur();
    if (s) {
      Object.assign(v, {
        prenom: s.prenom, nom: s.nom, email: s.email ?? '', cin: s.cin ?? '', sujet: s.sujet,
        directeurs: (isDoctorant(s) ? s.directeurs : [s.encadrant]).flatMap(p => (p.slug ? [p.slug] : [])),
        coEncadrants: s.coEncadrants.flatMap(p => (p.slug ? [p.slug] : [])),
        etablissement: s.etablissement, dateInscription: s.dateInscription, axe: s.axe?.slug ?? '',
        promotion: isDoctorant(s) ? '' : s.promotion, validation: s.validation,
      });
      this.photoUrl.set(s.photoUrl);
    } else if (c) {
      Object.assign(v, {
        prenom: c.prenom, nom: c.nom, email: c.email ?? '', cin: c.cin ?? '', grade: c.grade, etablissement: c.etablissement,
        axe: c.axe?.slug ?? '', dateRecrutement: c.dateRecrutement, statut: c.statut,
      });
      this.photoUrl.set(c.photoUrl);
    } else if (r) {
      Object.assign(v, {
        prenom: r.compte.prenom, nom: r.compte.nom, email: r.compte.email, telephone: r.telephone ?? '',
        institution: r.institution ?? '', domaines: (r.domaines ?? []).map(d => d.id),
        grade: r.grade ?? '', dateEntree: r.dateEntree ?? '', etablissementId: r.etablissement?.id ? String(r.etablissement.id) : '',
      });
      this.photoUrl.set(r.photoUrl ?? null);
    }
    this.v.set(v);
    this.initial = JSON.stringify(v);
    if (this.kind() === 'chercheurs') {
      this.etabApi.list().subscribe({ next: l => this.etablissements.set([...l].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))), error: () => {} });
      this.adminApi.getGradesCorps().subscribe({ next: l => this.knownGrades.set(l.map(g => g.grade).sort((a, b) => a.localeCompare(b, 'fr'))), error: () => {} });
    }
  }

  ngOnDestroy(): void {
    const url = this.photoUrl();
    if (this.photo() && url) URL.revokeObjectURL(url);
  }

  protected set<K extends Key>(key: K, value: Value[K]): void {
    this.v.update(v => ({ ...v, [key]: value }));
  }

  protected touch(key: Key): void {
    this.touched.update(t => new Set(t).add(key));
  }

  protected err(key: Key): string | null {
    return (this.submitted() || this.touched().has(key)) ? this.errors()[key] ?? null : null;
  }

  protected toggleDomaine(id: number, on: boolean): void {
    this.set('domaines', on ? [...this.v().domaines, id] : this.v().domaines.filter(x => x !== id));
    this.touch('domaines');
  }

  protected onPhoto(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { this.photoError.set('Choisissez une image (JPEG, PNG ou WebP).'); return; }
    if (file.size > MAX_PHOTO) { this.photoError.set('La photo ne doit pas dépasser 2 Mo.'); return; }
    this.photoError.set(null);
    const previous = this.photoUrl();
    if (this.photo() && previous) URL.revokeObjectURL(previous);
    this.photo.set(file);
    this.photoUrl.set(URL.createObjectURL(file));
  }

  protected submit(e: Event): void {
    e.preventDefault();
    this.submitted.set(true);
    if (this.errorCount()) {
      queueMicrotask(() => document.querySelector<HTMLElement>(`#${this.formId()} [aria-invalid="true"]`)?.focus());
      return;
    }
    const v = this.v();
    const trim = (s: string) => s.trim();
    const k = this.kind();
    if (k === 'doctorants' || k === 'masteriens') {
      const doc = k === 'doctorants';
      this.save.emit({
        kind: k,
        photo: this.photo(),
        input: {
          prenom: trim(v.prenom), nom: trim(v.nom), email: v.email || null, sujet: trim(v.sujet),
          encadrants: doc ? v.directeurs : v.directeurs.slice(0, 1),
          coEncadrants: v.coEncadrants.filter(c => !v.directeurs.includes(c)),
          axe: v.axe || null, etablissement: trim(v.etablissement) || SCHOOL, dateInscription: v.dateInscription,
          anneeThese: doc ? yearsSince(v.dateInscription) + 1 : null,
          promotion: doc ? null : v.promotion || promotionOf(v.dateInscription),
          cin: v.cin || null, validation: v.validation,
        },
      });
    } else if (k === 'cadres') {
      this.save.emit({
        kind: k,
        photo: this.photo(),
        input: {
          prenom: trim(v.prenom), nom: trim(v.nom), email: v.email || null, cin: v.cin || null, grade: v.grade,
          etablissement: trim(v.etablissement) || SCHOOL, axe: v.axe || null, dateRecrutement: v.dateRecrutement, statut: v.statut,
        },
      });
    } else {
      const update: ChercheurUpdate = {
        nom: trim(v.nom), prenom: trim(v.prenom), telephone: trim(v.telephone), institution: trim(v.institution), domaineIds: v.domaines,
        cin: cinToSend(v.cin), grade: trim(v.grade) || null, dateEntree: v.dateEntree || null,
        etablissementId: v.etablissementId ? Number(v.etablissementId) : null,
      };
      this.save.emit({
        kind: 'chercheurs',
        photo: this.photo(),
        update,
        creation: this.isNew() ? { ...update, email: trim(v.email), motDePasse: v.motDePasse, motDePasseProvisoire: true } : null,
      });
    }
  }

  /** Après un enregistrement réussi : l'état courant devient la référence (plus de modification en attente). */
  markSaved(): void {
    this.initial = JSON.stringify(this.v());
    this.photo.set(null);
  }
}
