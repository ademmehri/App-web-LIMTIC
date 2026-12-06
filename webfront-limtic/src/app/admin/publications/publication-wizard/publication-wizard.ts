import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { HttpEventType } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import {
  INDEXATIONS, KIND_LABEL, PublicationAuthor, PublicationDraft, PublicationKind, VISIBILITY_LABEL, blankDraft,
} from '../../../models/publication-draft.model';
import { PublicationResponse } from '../../../models/publication.model';
import { Chercheur } from '../../../models/moderator.model';
import { AdminService } from '../../../services/admin-service';
import { AuthService } from '../../../services/auth-service';
import { IaAssistant, ReferenceProposal, SimilarPublication } from '../../../services/ia-assistant.service';
import { PublicationAdminService } from '../../../services/publication-admin.service';
import { PublicationService } from '../../../services/publication-service';
import { StudentService } from '../../../services/student.service';
import { Icon, IconName } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { AdminAccess } from '../../core/admin-access.service';
import { normalize } from '../../core/admin-search.service';
import { AdminStore } from '../../core/admin-store.service';
import { MemberOptions, MemberOptionsService } from '../../core/member-options.service';
import { FileDropzone, formatSize } from '../../ui/file-dropzone/file-dropzone';
import { PickOption } from '../../ui/person-picker/person-picker';
import { AuthorPicker } from '../author-picker/author-picker';

interface StepDef { title: string; lead: string; why: string; }

const STEPS: StepDef[] = [
  { title: 'Type de publication', lead: 'Choisissez la nature de la publication.',
    why: 'Le type détermine les informations demandées ensuite et la rubrique du rapport d’activité où la publication sera comptée.' },
  { title: 'Informations', lead: 'Références bibliographiques de la publication.',
    why: 'Ces références servent à générer les citations (APA, IEEE, BibTeX) et à repérer les doublons.' },
  { title: 'Auteurs', lead: 'Dans l’ordre de signature.',
    why: 'L’ordre est celui de l’article. Les auteurs du LIMTIC sont reliés à leur fiche et la publication apparaît sur leur profil.' },
  { title: 'Fichier et résumé', lead: 'PDF de la publication, résumé et mots-clés.',
    why: 'Le résumé est généré à partir du PDF : relisez-le avant de continuer. Les mots-clés améliorent la recherche sur le site.' },
  { title: 'Axe et visibilité', lead: 'Rattachement et diffusion.',
    why: 'L’axe rattache la publication aux statistiques de l’équipe. La visibilité décide qui peut télécharger le PDF.' },
  { title: 'Vérification', lead: 'Relisez avant de soumettre.',
    why: 'Après soumission, l’administration valide la publication avant sa mise en ligne. Vous serez notifié en cas de rejet.' },
];

const KIND_ICON: Record<PublicationKind, IconName> = {
  REVUE: 'book', CONFERENCE_INTERNATIONALE: 'globe', CONFERENCE_NATIONALE: 'users', CHAPITRE: 'layers', OUVRAGE: 'book', RAPPORT_TECHNIQUE: 'file',
};
const KIND_HINT: Record<PublicationKind, string> = {
  REVUE: 'Article publié dans une revue à comité de lecture.',
  CONFERENCE_INTERNATIONALE: 'Communication dans une conférence internationale avec actes.',
  CONFERENCE_NATIONALE: 'Communication dans une conférence ou un colloque national.',
  CHAPITRE: 'Chapitre dans un ouvrage collectif.',
  OUVRAGE: 'Livre ou ouvrage complet, publié par un éditeur.',
  RAPPORT_TECHNIQUE: 'Rapport de recherche ou rapport technique.',
};

const MAX_PDF = 20 * 1024 * 1024;
const MAX_KEYWORDS = 10;
const DOI = /^10\.\d{4,9}\/\S+$/i;
const WHEN = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

type Errors = Record<string, string>;

/** Assistant de saisie d'une publication en 6 étapes (/admin/publications/nouvelle et /:id/modifier). */
@Component({
  selector: 'app-publication-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, FileDropzone, AuthorPicker],
  templateUrl: './publication-wizard.html',
  styleUrls: ['./publication-wizard.css', './publication-wizard-steps.css', './publication-wizard-fields.css', './publication-wizard-review.css', './publication-wizard-tags.css'],
})
export class PublicationWizard {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pubs = inject(PublicationService);
  private readonly admin = inject(AdminService);
  private readonly service = inject(PublicationAdminService);
  private readonly toast = inject(ToastService);
  private readonly store = inject(AdminStore);
  private readonly auth = inject(AuthService);

  protected readonly staff = inject(AdminAccess).isStaff();
  protected readonly steps = STEPS;
  protected readonly kinds = Object.keys(KIND_LABEL) as PublicationKind[];
  protected readonly kindLabel = KIND_LABEL;
  protected readonly kindIcon = KIND_ICON;
  protected readonly kindHint = KIND_HINT;
  protected readonly visibilities = Object.entries(VISIBILITY_LABEL) as [PublicationDraft['visibilite'], { label: string; hint: string }][];
  protected readonly visibilityLabel = VISIBILITY_LABEL;
  protected readonly indexations = INDEXATIONS;
  protected readonly maxKeywords = MAX_KEYWORDS;
  protected readonly doiLookup = this.service.doiLookupAvailable;
  protected readonly formatSize = formatSize;
  protected readonly year = new Date().getFullYear();

  private readonly editId = Number(this.route.snapshot.paramMap.get('id')) || null;
  private readonly draftKey = `limtic_pub_brouillon_${this.auth.user()?.email ?? 'anonyme'}_${this.editId ?? 'nouvelle'}`;

  protected readonly loading = signal(this.editId !== null);
  protected readonly loadError = signal(false);
  protected readonly d = signal<PublicationDraft>(blankDraft());
  protected readonly step = signal(0);
  protected readonly reached = signal(0);
  protected readonly attempted = signal<ReadonlySet<number>>(new Set());
  protected readonly file = signal<File | null>(null);
  protected readonly keywordInput = signal('');
  protected readonly savedAt = signal<string | null>(null);
  protected readonly resumeOffer = signal<{ draft: PublicationDraft; savedAt: string } | null>(null);
  protected readonly submitting = signal(false);
  protected readonly progress = signal<number | null>(null);
  protected readonly doiBusy = signal(false);

  protected readonly analysing = signal(false);
  protected readonly analysisStep = signal(0);
  protected readonly analysisDone = signal(false);
  protected readonly analysisSteps = ['Lecture du document PDF', 'Génération du résumé', 'Extraction des mots-clés'];

  // ── Aides de l'IA (point 5) : elle propose, la personne vérifie ─────
  private readonly ia = inject(IaAssistant);
  protected readonly iaOn = this.ia.available;
  protected readonly refText = signal('');
  protected readonly refBusy = signal(false);
  protected readonly axesBusy = signal(false);
  protected readonly suggestedAxes = signal<{ id: number; nom: string }[] | null>(null);
  protected readonly similar = signal<SimilarPublication[]>([]);
  private similarFor = '';

  protected readonly options = toSignal(inject(MemberOptionsService).load(), { initialValue: { people: [], researchers: [], axes: [], domaines: [] } as MemberOptions });
  private readonly doctorants = toSignal(
    inject(StudentService).list('doctorants').pipe(
      map(list => list.map<PickOption>(s => ({ key: s.slug, name: `${s.prenom} ${s.nom}`, photo: s.photoUrl, detail: 'Doctorant', kind: 'doctorant' }))),
      catchError(() => of([] as PickOption[]))),
    { initialValue: [] as PickOption[] },
  );
  protected readonly people = computed(() => [...this.options().people, ...this.doctorants()]);
  private readonly publicList = toSignal(this.pubs.listerPubliees().pipe(catchError(() => of([] as PublicationResponse[]))), { initialValue: [] as PublicationResponse[] });
  private readonly chercheurs = toSignal(
    this.staff ? this.admin.getChercheurs().pipe(catchError(() => of([] as Chercheur[]))) : of([] as Chercheur[]),
    { initialValue: [] as Chercheur[] },
  );

  protected readonly errors = computed<Errors[]>(() => {
    const d = this.d();
    const e: Errors[] = [{}, {}, {}, {}, {}, {}];
    if (!d.type) e[0]['type'] = 'Choisissez le type de publication.';
    if (!d.titre.trim()) e[1]['titre'] = 'Indiquez le titre.';
    if (!d.annee || d.annee < 1950 || d.annee > this.year + 1) e[1]['annee'] = `Indiquez une année entre 1950 et ${this.year + 1}.`;
    if (d.doi.trim() && !DOI.test(d.doi.trim())) e[1]['doi'] = 'Format attendu : 10.xxxx/identifiant.';
    if (d.type === 'REVUE' && !d.journal.trim()) e[1]['journal'] = 'Indiquez le nom de la revue.';
    if (d.type?.startsWith('CONFERENCE')) {
      if (!d.conference.trim()) e[1]['conference'] = 'Indiquez le nom de la conférence.';
      if (d.dateDebut && d.dateFin && d.dateFin < d.dateDebut) e[1]['dateFin'] = 'La date de fin précède la date de début.';
    }
    if (d.issn.trim() && !/^\d{4}-?\d{3}[\dX]$/i.test(d.issn.trim())) e[1]['issn'] = 'Format attendu : 1234-567X.';
    if (d.isbn.trim() && !/^(\d{9}[\dX]|\d{13})$/i.test(d.isbn.replace(/[\s-]/g, ''))) e[1]['isbn'] = 'ISBN attendu : 10 ou 13 chiffres.';
    if (d.type === 'OUVRAGE' && !d.editeur.trim()) e[1]['editeur'] = 'Indiquez l’éditeur.';
    if (d.type === 'CHAPITRE') {
      if (!d.ouvrage.trim()) e[1]['ouvrage'] = 'Indiquez le titre de l’ouvrage.';
      if (!d.editeur.trim()) e[1]['editeur'] = 'Indiquez l’éditeur.';
    }
    if (d.type === 'RAPPORT_TECHNIQUE' && !d.institution.trim()) e[1]['institution'] = 'Indiquez l’institution.';
    if (!d.auteurs.length) e[2]['auteurs'] = 'Ajoutez au moins un auteur.';
    else if (!d.auteurs.some(a => a.interne)) e[2]['auteurs'] = 'Au moins un auteur doit être membre du LIMTIC.';
    if (d.resume.length > 2000) e[3]['resume'] = 'Le résumé ne doit pas dépasser 2 000 caractères.';
    if (this.analysing()) e[3]['analyse'] = 'Patientez pendant l’analyse du PDF.';
    if (!d.axes.length) e[4]['axes'] = 'Choisissez au moins un axe de recherche.';
    return e;
  });
  protected readonly stepValid = computed(() => this.errors().map(e => Object.keys(e).length === 0));
  protected readonly allValid = computed(() => this.stepValid().slice(0, 5).every(Boolean));

  protected readonly duplicates = computed(() => {
    const d = this.d();
    const title = normalize(d.titre.trim());
    const doi = d.doi.trim().toLowerCase();
    if (title.length < 12 && !doi) return [];
    const seen = new Map<number, PublicationResponse>();
    for (const p of [...(this.store.publications() ?? []), ...this.publicList()]) seen.set(p.id, p);
    return [...seen.values()].filter(p => p.id !== d.id
      && ((doi && p.doi?.toLowerCase() === doi) || (title.length >= 12 && normalize(p.titre ?? '') === title)));
  });

  protected readonly duplicateReason = computed(() => {
    const doi = this.d().doi.trim().toLowerCase();
    return doi && this.duplicates().some(p => (p.doi ?? '').toLowerCase() === doi) ? 'DOI' : 'titre';
  });

  protected readonly axisNames = computed(() => {
    const byId = new Map(this.options().domaines.map(x => [x.id, x.nom]));
    return this.d().axes.map(id => byId.get(id) ?? `Axe ${id}`);
  });

  constructor() {
    this.ia.check();
    // Étape « Vérification » : publications déjà en ligne qui ressemblent (une fois par titre et résumé).
    effect(() => {
      if (this.step() !== 5) return;
      const { titre, resume, id } = untracked(this.d);
      const key = `${titre}\n${resume}`;
      if (key === this.similarFor || titre.trim().length < 10) return;
      this.similarFor = key;
      untracked(() => this.ia.similarPublications(titre, resume, id).pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: list => this.similar.set(list), error: () => this.similar.set([]) }));
    });

    if (this.editId) {
      this.admin.getPublication(this.editId).pipe(takeUntilDestroyed()).subscribe({
        next: p => {
          this.d.set(this.service.fromResponse(p));
          this.reached.set(5);
          this.loading.set(false);
          this.offerStoredDraft();
        },
        error: () => { this.loading.set(false); this.loadError.set(true); },
      });
    } else {
      this.offerStoredDraft();
    }

    // Nouvelle publication d'un chercheur : il figure d'office en premier auteur (retirable), pour que la
    // publication apparaisse sur sa page une fois validée.
    if (!this.editId && !this.staff) {
      let done = false;
      effect(() => {
        const people = this.people();
        if (done || !people.length || untracked(this.resumeOffer)) return;
        done = true;
        const u = this.auth.user();
        const me = u && people.find(p => p.kind !== 'doctorant' && normalize(p.name) === normalize(`${u.prenom} ${u.nom}`));
        if (!me || untracked(this.d).auteurs.length) return;
        const [prenom, ...rest] = me.name.split(' ');
        this.autoAuthorKey = `i-${me.key}`;
        untracked(() => this.set('auteurs', [{
          key: `i-${me.key}`, interne: true, ref: me.key, kind: 'chercheur', prenom, nom: rest.join(' '),
          etablissement: 'LIMTIC', photoUrl: me.photo ?? null,
        }]));
      });
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let first = true;
    effect(() => {
      const draft = this.d();
      if (first) { first = false; return; }
      if (untracked(this.loading) || untracked(this.resumeOffer)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; this.savedAt.set(this.service.saveDraft(this.draftKey, draft)); }, 800);
    });
    const flush = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      if (!this.submitting()) this.service.saveDraft(this.draftKey, this.d());
    };
    if (typeof window !== 'undefined') window.addEventListener('pagehide', flush);
    this.destroyRef.onDestroy(() => {
      flush();
      if (typeof window !== 'undefined') window.removeEventListener('pagehide', flush);
    });
  }

  private offerStoredDraft(): void {
    const stored = this.service.loadDraft(this.draftKey);
    if (stored && JSON.stringify(stored.draft) !== JSON.stringify(this.d())) this.resumeOffer.set(stored);
  }

  protected resume(): void {
    const offer = this.resumeOffer();
    if (!offer) return;
    this.d.set(offer.draft);
    this.savedAt.set(offer.savedAt);
    this.resumeOffer.set(null);
    this.reached.set(this.editId ? 5 : this.stepValid().findIndex(v => !v) === -1 ? 5 : Math.max(0, this.stepValid().findIndex(v => !v)));
    this.toast.info('Brouillon repris. Le PDF doit être joint à nouveau.');
  }

  protected discardOffer(): void {
    this.service.clearDraft(this.draftKey);
    this.resumeOffer.set(null);
  }

  protected when(iso: string): string {
    return WHEN.format(new Date(iso)).replace(':', ' h ');
  }

  // ── Navigation ─────────────────────────────────────────────────────
  protected go(i: number): void {
    if (i > this.reached() || i === this.step()) return;
    this.step.set(i);
    this.focusTitle();
  }

  protected next(): void {
    const s = this.step();
    this.attempted.update(a => new Set(a).add(s));
    if (!this.stepValid()[s]) {
      queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"], .is-invalid input, .is-invalid textarea')?.focus());
      return;
    }
    this.step.set(s + 1);
    this.reached.update(r => Math.max(r, s + 1));
    this.focusTitle();
  }

  protected prev(): void {
    if (this.step() > 0) { this.step.update(s => s - 1); this.focusTitle(); }
  }

  private focusTitle(): void {
    queueMicrotask(() => {
      const h = this.host.nativeElement.querySelector<HTMLElement>('#wz-title');
      h?.focus();
      h?.scrollIntoView({ block: 'nearest' });
    });
  }

  protected err(step: number, key: string): string | null {
    return this.attempted().has(step) ? this.errors()[step][key] ?? null : null;
  }

  protected saveDraft(): void {
    this.savedAt.set(this.service.saveDraft(this.draftKey, this.d()));
    this.toast.success('Brouillon enregistré dans ce navigateur.');
  }

  // ── Champs ─────────────────────────────────────────────────────────
  protected set<K extends keyof PublicationDraft>(key: K, value: PublicationDraft[K]): void {
    this.d.update(d => ({ ...d, [key]: value }));
  }

  protected text(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected toggleIn<K extends 'indexation' | 'axes'>(key: K, value: PublicationDraft[K][number], on: boolean): void {
    const list = this.d()[key] as unknown[];
    this.set(key, (on ? [...list, value] : list.filter(v => v !== value)) as PublicationDraft[K]);
  }

  protected setAuthors(list: PublicationAuthor[]): void {
    this.set('auteurs', list);
  }

  protected chooseType(kind: PublicationKind): void {
    this.set('type', kind);
  }

  protected fillFromDoi(): void {
    const doi = this.d().doi.trim();
    if (!DOI.test(doi)) { this.toast.error('Saisissez d’abord un DOI valide (10.xxxx/identifiant).'); return; }
    this.doiBusy.set(true);
    this.service.lookupDoi(doi).subscribe({
      next: data => {
        this.doiBusy.set(false);
        this.d.update(d => ({ ...d, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null && v !== '')), doi }));
        this.toast.success('Informations récupérées à partir du DOI : vérifiez-les.');
      },
      error: err => { this.doiBusy.set(false); this.toast.error(httpErrorMessage(err, 'Aucune information trouvée pour ce DOI.')); },
    });
  }

  // ── Référence collée et axes suggérés (IA) ───────────────────────
  protected fillFromReference(): void {
    const texte = this.refText().trim();
    if (!texte || this.refBusy()) return;
    this.refBusy.set(true);
    this.ia.reference(texte).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { this.refBusy.set(false); this.applyReference(r); },
      error: err => { this.refBusy.set(false); this.toast.error(httpErrorMessage(err, 'La référence n’a pas pu être lue.')); },
    });
  }

  /** Auteur ajouté d'office (le chercheur connecté) : la référence collée le remplace s'il est encore seul. */
  private autoAuthorKey: string | null = null;

  private applyReference(r: ReferenceProposal): void {
    const kind = r.type && r.type in KIND_LABEL ? r.type as PublicationKind : null;
    const d = this.d();
    const fill = (cur: string, v: string | null) => cur.trim() ? cur : (v ?? '');
    const people = this.people();
    const onlyAuto = d.auteurs.length === 1 && d.auteurs[0].key === this.autoAuthorKey;
    const replace = r.auteurs.length > 0 && (!d.auteurs.length || onlyAuto);
    const auteurs = replace ? r.auteurs.map((a, i) => this.authorFrom(a.prenom, a.nom, i, people)) : d.auteurs;
    this.d.set({
      ...d,
      type: d.type ?? kind,
      titre: fill(d.titre, r.titre),
      annee: d.annee ?? r.annee,
      doi: fill(d.doi, r.doi),
      journal: fill(d.journal, r.revue),
      conference: fill(d.conference, r.conference),
      ouvrage: fill(d.ouvrage, r.ouvrage),
      editeur: fill(d.editeur, r.editeur),
      volume: fill(d.volume, r.volume),
      numero: fill(d.numero, r.numero),
      pages: fill(d.pages, r.pages),
      isbn: fill(d.isbn, r.isbn),
      auteurs,
    });
    const linked = auteurs.filter(a => a.interne).length;
    this.toast.success(`Référence lue : vérifiez chaque champ.${replace ? ` ${linked} auteur(s) sur ${auteurs.length} relié(s) au LIMTIC.` : ''}`);
    if (!this.d().type) this.toast.info('Choisissez le type de publication.');
  }

  /** Relie un auteur à une fiche du laboratoire : nom complet identique, ou initiale du prénom et nom (fiche unique). */
  private authorFrom(prenom: string, nom: string, i: number, people: PickOption[]): PublicationAuthor {
    const full = normalize(`${prenom} ${nom}`);
    const n = normalize(nom);
    const ini = normalize(prenom).charAt(0);
    let match = people.find(p => normalize(p.name) === full || normalize(p.name).split(' ').sort().join(' ') === full.split(' ').sort().join(' '));
    if (!match && n) {
      const c = people.filter(p => { const w = normalize(p.name).split(' '); return w.slice(1).join(' ') === n && (!ini || w[0].startsWith(ini)); });
      if (c.length === 1) match = c[0];
    }
    if (match) {
      const [pr, ...rest] = match.name.split(' ');
      return { key: `i-${match.key}-${i}`, interne: true, ref: match.key, kind: match.kind === 'doctorant' ? 'doctorant' : 'chercheur',
        prenom: pr, nom: rest.join(' '), etablissement: 'LIMTIC', photoUrl: match.photo ?? null };
    }
    return { key: `e-${i}-${Date.now()}`, interne: false, ref: null, kind: null, prenom, nom, etablissement: null, photoUrl: null };
  }

  protected suggestAxes(): void {
    const { titre, resume } = this.d();
    if (this.axesBusy()) return;
    this.axesBusy.set(true);
    this.ia.suggestAxes(titre, resume).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.axesBusy.set(false);
        this.suggestedAxes.set(list);
        for (const a of list) if (!this.d().axes.includes(a.id)) this.toggleIn('axes', a.id, true);
      },
      error: err => { this.axesBusy.set(false); this.toast.error(httpErrorMessage(err, 'Aucune suggestion d’axe n’a pu être faite.')); },
    });
  }

  // ── Mots-clés ──────────────────────────────────────────────────────
  protected onKeyword(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      this.addKeyword();
    } else if (e.key === 'Backspace' && !this.keywordInput() && this.d().motsCles.length) {
      this.set('motsCles', this.d().motsCles.slice(0, -1));
    }
  }

  protected addKeyword(): void {
    const mc = this.keywordInput().trim();
    const list = this.d().motsCles;
    if (mc && !list.some(m => m.toLowerCase() === mc.toLowerCase()) && list.length < MAX_KEYWORDS) this.set('motsCles', [...list, mc]);
    this.keywordInput.set('');
  }

  protected removeKeyword(mc: string): void {
    this.set('motsCles', this.d().motsCles.filter(m => m !== mc));
  }

  // ── PDF et analyse (reprise de l'existant : résumé puis mots-clés) ──
  protected onFile(files: File[]): void {
    const f = files[0];
    if (!f) return;
    this.file.set(f);
    this.set('fichierNom', f.name);
    this.analyse(f);
  }

  protected removeFile(): void {
    if (this.analysing()) return;
    this.file.set(null);
    this.set('fichierNom', null);
    this.analysisDone.set(false);
  }

  protected analyse(f = this.file()): void {
    if (!f) return;
    this.analysing.set(true);
    this.analysisDone.set(false);
    this.analysisStep.set(0);
    setTimeout(() => {
      this.analysisStep.set(1);
      this.pubs.resumerPdf(f).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: res => {
          this.set('resume', (res.resume ?? '').slice(0, 2000));
          this.analysisStep.set(2);
          this.toast.info(res.resumeAuteur
            ? 'Résumé et mots-clés repris de l’article : vérifiez-les.'
            : 'L’article n’a pas de résumé : celui-ci est rédigé par l’IA, relisez-le.');
          const addKeywords = (mots: string[]) =>
            this.set('motsCles', [...new Set([...this.d().motsCles, ...mots])].slice(0, MAX_KEYWORDS));
          if (res.motsCles?.length) {
            addKeywords(res.motsCles);
            this.finishAnalysis(true);
            return;
          }
          this.pubs.extraireMotsCles(res.resume).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: mots => { addKeywords(mots); this.finishAnalysis(true); },
            error: () => this.finishAnalysis(true),
          });
        },
        error: () => {
          this.finishAnalysis(false);
          this.toast.error('L’analyse automatique a échoué : saisissez le résumé et les mots-clés vous-même.');
        },
      });
    }, 400);
  }

  private finishAnalysis(ok: boolean): void {
    this.analysisStep.set(3);
    this.analysing.set(false);
    this.analysisDone.set(ok);
  }

  // ── Soumission ─────────────────────────────────────────────────────
  protected submit(): void {
    this.attempted.set(new Set([0, 1, 2, 3, 4, 5]));
    const firstInvalid = this.stepValid().findIndex(v => !v);
    if (firstInvalid !== -1 && firstInvalid < 5) {
      this.step.set(firstInvalid);
      this.toast.error(`Étape ${firstInvalid + 1} incomplète : corrigez les champs signalés.`);
      this.focusTitle();
      return;
    }
    this.submitting.set(true);
    this.progress.set(this.file() ? 0 : null);
    this.service.submit(this.d(), this.file(), this.compteId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ev => {
        if (ev.type === HttpEventType.UploadProgress && ev.total) this.progress.set(Math.round((ev.loaded / ev.total) * 100));
        if (ev.type === HttpEventType.Response) {
          this.service.clearDraft(this.draftKey);
          this.store.loadPublications().subscribe();
          this.toast.success(this.editId
            ? 'Publication mise à jour.'
            : this.staff ? 'Publication enregistrée.' : 'Publication soumise : l’administration va l’examiner.');
          this.router.navigate([this.staff ? '/admin/publications' : '/admin/mes-publications']);
        }
      },
      error: err => {
        this.submitting.set(false);
        this.progress.set(null);
        this.toast.error(httpErrorMessage(err, 'L’envoi a échoué. Votre brouillon est conservé : réessayez.'));
      },
    });
  }

  /** Administration : la publication est rattachée au compte du premier auteur interne. */
  private compteId(): number | null {
    if (!this.staff) return null;
    const first = this.d().auteurs.find(a => a.interne);
    if (!first) return null;
    const name = normalize(`${first.prenom} ${first.nom}`);
    return this.chercheurs().find(c => normalize(`${c.compte.prenom} ${c.compte.nom}`) === name)?.compte.id ?? null;
  }

  protected names(list: { nom: string }[]): string {
    return list.map(a => a.nom).join(', ');
  }

  protected authorNames(): string {
    return this.d().auteurs.map(a => `${a.prenom} ${a.nom}`).join(', ');
  }
}
