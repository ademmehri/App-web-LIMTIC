/**
 * API publique et d'administration des membres (partie Iheb) : DTO renvoyés par le back
 * (`backendweb-limtic/.../dto/MembreDtos`) et adaptateurs vers les modèles du front.
 * Règle : un champ absent du DTO reste vide ou `null` (donc masqué), jamais inventé.
 */
import { AxisCounts, AxisLead, AxisSummary } from '../../models/axis.model';
import {
  GradeCode, ResearchAxis, ResearcherProfile, ResearcherStatus, ResearcherSummary, Supervision,
} from '../../models/researcher.model';
import {
  AdminStudent, Doctorant, DoctorantProfile, Masterien, MasterienProfile, ProfileSupervisor, StudentSupervisor, ValidationStatus,
} from '../../models/student.model';
import { slugWithId, slugify } from './api-helpers';

// ── DTO du back ──────────────────────────────────────────────────────
export interface DomaineSimpleDto { id: number; nom: string; description: string | null; }
export interface MembreSimpleDto { id: number; nomComplet: string; }
export interface EncadrementDto { id: number; nomComplet: string; sujet: string | null; statut: string; }
export interface EtablissementRefDto { id: number; nom: string; universite: string | null; ville: string | null; }

export interface ChercheurListeDto {
  id: number; nom: string; prenom: string; grade: string | null; corps: 'A' | 'B' | null;
  specialite: string | null; photoUrl: string | null; statut: 'ACTIF' | 'RETRAITE' | null;
  etablissement: string | null; axes: DomaineSimpleDto[] | null;
  orcid?: string | null; googleScholarUrl?: string | null; researchGateUrl?: string | null; linkedinUrl?: string | null;
}
export interface ChercheurDetailDto extends ChercheurListeDto {
  bureau: string | null; email: string | null; telephone: string | null; biographie: string | null;
  motDuDirecteur: string | null; doctorants: EncadrementDto[] | null; masteriens: EncadrementDto[] | null;
}
export interface DoctorantPublicDto {
  id: number; nom: string; prenom: string; photoUrl: string | null; sujetThese: string | null;
  directeurs: MembreSimpleDto[] | null; dateInscription: string | null; anneePremiereInscription: number | null;
  statut: 'EN_COURS' | 'SOUTENU' | 'ABANDON'; dateSoutenance: string | null; mention: string | null;
  axe: DomaineSimpleDto | null;
}
export interface MasterienPublicDto {
  id: number; nom: string; prenom: string; photoUrl: string | null; sujetMemoire: string | null;
  encadrants: MembreSimpleDto[] | null; promotion: string | null; statut: 'EN_COURS' | 'DIPLOME';
  dateSoutenance: string | null; mention: string | null; axe: DomaineSimpleDto | null;
}
export interface DoctorantAdminDto extends Omit<DoctorantPublicDto, never> {
  /** « •••• 1234 » : le CIN en clair passe par GET /api/admin/doctorants/{id}/cin (journalisé). */
  cinMasque: string | null; etablissement: EtablissementRefDto | null;
}
export interface MasterienAdminDto extends MasterienPublicDto {
  cinMasque: string | null; etablissement: EtablissementRefDto | null; anneePremiereInscription: number | null;
}
export interface AxeDetailDto {
  id: number; nom: string; description: string | null;
  responsables: MembreSimpleDto[] | null; membres: MembreSimpleDto[] | null;
  /** Contenu de la page : acronyme et images aussi dans la liste ; le reste seulement dans le détail. */
  acronyme?: string | null;
  imagePrincipaleUrl?: string | null;
  imageSecondaireUrl?: string | null;
  presentation?: string | null;
  phraseForte?: { texte: string; motsEnValeur: string[] | null } | null;
  sousThemes?: { id: number; slug: string; intitule: string; description: string | null; motsCles: string[] | null; ordre: number }[] | null;
  galerie?: { id: number; url: string; alt: string; titre: string | null; annee: number | null; legende: string | null; ordre: number }[] | null;
}

// ── Grades ───────────────────────────────────────────────────────────
const GRADE_PATTERNS: [RegExp, GradeCode][] = [
  [/^professeur/, 'PR'],
  [/^maitre de conferences?/, 'MC'],
  [/^maitre technologue/, 'MT'],
  [/^maitre[- ]assistant/, 'MA'],
  [/^technologue/, 'TE'],
  [/^assistant/, 'AS'],
];

/**
 * Libellé du back (« Maître de Conférences ») → code du front. Un grade inconnu est gardé
 * tel quel : `gradeLabel()` affiche alors le libellé reçu.
 */
export function toGradeCode(grade: string | null | undefined): GradeCode {
  if (!grade) return '' as GradeCode;
  const g = grade.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  return GRADE_PATTERNS.find(([re]) => re.test(g))?.[1] ?? (grade as GradeCode);
}

// ── Adaptateurs ──────────────────────────────────────────────────────
export const axisSlug = (d: { id: number; nom: string }) => slugWithId(d.nom, d.id);
export const personSlug = (nom: string, prenom: string, id: number) => slugWithId(`${nom} ${prenom}`, id);
/** `nomComplet` du back = « NOM Prénom » : même slug que la fiche (`personSlug`). */
export const simpleSlug = (m: MembreSimpleDto) => slugWithId(m.nomComplet, m.id);

export function toAxis(d: DomaineSimpleDto): ResearchAxis {
  return { slug: axisSlug(d), nom: d.nom };
}

/** Les noms renvoyés par `MembreSimpleDto` ne séparent pas nom et prénom : tout est dans `nom`. */
function toSupervisor(m: MembreSimpleDto): StudentSupervisor {
  return { nom: m.nomComplet, prenom: '', slug: simpleSlug(m) };
}

function status(s: ChercheurListeDto['statut']): ResearcherStatus {
  return s === 'RETRAITE' ? 'RETRAITE' : 'ACTIF';
}

const orcidUrl = (v: string | null | undefined) => !v ? null : /^https?:/i.test(v) ? v : `https://orcid.org/${v.trim()}`;

export function toResearcherSummary(d: ChercheurListeDto): ResearcherSummary {
  return {
    slug: personSlug(d.nom, d.prenom, d.id),
    prenom: d.prenom ?? '',
    nom: d.nom ?? '',
    grade: toGradeCode(d.grade),
    statut: status(d.statut),
    etablissement: d.etablissement ?? '',
    specialite: d.specialite?.trim() || null,
    photoUrl: d.photoUrl,
    axes: (d.axes ?? []).map(toAxis),
    liens: {
      googleScholar: d.googleScholarUrl ?? null, orcid: orcidUrl(d.orcid),
      researchGate: d.researchGateUrl ?? null, linkedin: d.linkedinUrl ?? null,
    },
    nbPublications: null,
  };
}

export function toResearcherProfile(d: ChercheurDetailDto): ResearcherProfile {
  return {
    ...toResearcherSummary(d),
    liens: {
      googleScholar: d.googleScholarUrl, orcid: orcidUrl(d.orcid), researchGate: d.researchGateUrl,
      linkedin: d.linkedinUrl, email: d.email,
    },
    biographie: d.biographie,
    bureau: d.bureau,
    stats: {
      publications: null,
      doctorantsEncadres: d.doctorants ? d.doctorants.length : null,
      projets: null,
    },
  };
}

/** Année universitaire commençant en septembre : 2026-10-01 → 2026, 2026-03-01 → 2025. */
function academicStart(d: Date): number {
  return d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
}

function thesisYear(dto: DoctorantPublicDto): number {
  const first = dto.anneePremiereInscription
    ?? (dto.dateInscription ? academicStart(new Date(dto.dateInscription)) : null);
  return first == null ? 0 : Math.max(1, academicStart(new Date()) - first + 1);
}

export function toDoctorant(d: DoctorantPublicDto, etablissement = ''): Doctorant {
  const directeurs = (d.directeurs ?? []).map(toSupervisor);
  return {
    id: d.id,
    slug: personSlug(d.nom, d.prenom, d.id),
    nom: d.nom ?? '', prenom: d.prenom ?? '',
    photoUrl: d.photoUrl,
    sujet: d.sujetThese ?? '',
    directeurs,
    coEncadrants: [],
    axe: d.axe ? toAxis(d.axe) : null,
    etablissement,
    dateInscription: d.dateInscription ?? '',
    dateSoutenance: d.dateSoutenance,
    mention: d.mention,
    anneeThese: thesisYear(d),
    statut: d.statut === 'SOUTENU' ? 'SOUTENU' : 'EN_COURS',
  };
}

export function toMasterien(d: MasterienPublicDto, etablissement = ''): Masterien {
  const [first, ...others] = (d.encadrants ?? []).map(toSupervisor);
  return {
    id: d.id,
    slug: personSlug(d.nom, d.prenom, d.id),
    nom: d.nom ?? '', prenom: d.prenom ?? '',
    photoUrl: d.photoUrl,
    sujet: d.sujetMemoire ?? '',
    encadrant: first ?? { nom: '', prenom: '', slug: null },
    coEncadrants: others,
    axe: d.axe ? toAxis(d.axe) : null,
    etablissement,
    dateInscription: '',
    dateSoutenance: d.dateSoutenance,
    mention: d.mention,
    promotion: d.promotion ?? '',
    statut: d.statut === 'DIPLOME' ? 'DIPLOME' : 'EN_COURS',
  };
}

const EMPTY_EXTRAS = {
  resume: null, motsCles: [], biographie: null, etapes: [], nbPublications: null, liens: {},
} as const;

/** Fiche publique : le back ne fournit ni étapes, ni grade des encadrants, ni résumé. */
export function toDoctorantProfile(d: DoctorantPublicDto): DoctorantProfile {
  const base = toDoctorant(d);
  const encadrants: ProfileSupervisor[] = base.directeurs.map((s, i) => ({
    ...s, photoUrl: null, grade: null, role: i === 0 ? 'DIRECTEUR' : 'CO_DIRECTEUR',
  }));
  return { ...base, ...EMPTY_EXTRAS, motsCles: [], etapes: [], encadrants };
}

export function toMasterienProfile(d: MasterienPublicDto): MasterienProfile {
  const base = toMasterien(d);
  const encadrants: ProfileSupervisor[] = [base.encadrant, ...base.coEncadrants]
    .filter(s => s.slug)
    .map((s, i) => ({ ...s, photoUrl: null, grade: null, role: i === 0 ? 'ENCADRANT' : 'CO_ENCADRANT' }));
  return { ...base, ...EMPTY_EXTRAS, motsCles: [], etapes: [], encadrants };
}

/** Encadrements d'un chercheur, à partir des listes publiques filtrées sur son identifiant. */
export function toSupervisions(researcherId: number, docs: DoctorantPublicDto[], masters: MasterienPublicDto[]): Supervision[] {
  const role = (list: MembreSimpleDto[] | null) => (list?.[0]?.id === researcherId ? 'DIRECTEUR' : 'CO_ENCADRANT') as Supervision['role'];
  const others = (list: MembreSimpleDto[] | null) => (list ?? []).filter(m => m.id !== researcherId)
    .map(m => ({ prenom: '', nom: m.nomComplet, photoUrl: null, slug: simpleSlug(m) }));
  const year = (date: string | null) => (date ? new Date(date).getFullYear() : 0);
  return [
    ...docs.filter(d => d.statut !== 'ABANDON').map(d => ({
      id: d.id,
      etudiant: { id: d.id, prenom: d.prenom, nom: d.nom, photoUrl: d.photoUrl, slug: personSlug(d.nom, d.prenom, d.id) },
      type: 'THESE' as const,
      sujet: d.sujetThese ?? '',
      role: role(d.directeurs),
      coEncadrants: others(d.directeurs),
      dateInscription: d.dateInscription,
      anneePremiereInscription: d.anneePremiereInscription ?? year(d.dateInscription),
      statut: d.statut === 'SOUTENU' ? 'SOUTENU' as const : 'EN_COURS' as const,
      dateSoutenance: d.dateSoutenance,
      mention: d.mention,
      ficheSlug: personSlug(d.nom, d.prenom, d.id),
    })),
    ...masters.map(m => ({
      id: m.id,
      etudiant: { id: m.id, prenom: m.prenom, nom: m.nom, photoUrl: m.photoUrl, slug: personSlug(m.nom, m.prenom, m.id) },
      type: 'MASTERE' as const,
      sujet: m.sujetMemoire ?? '',
      role: role(m.encadrants),
      coEncadrants: others(m.encadrants),
      dateInscription: null,
      anneePremiereInscription: Number(/\d{4}/.exec(m.promotion ?? '')?.[0] ?? 0),
      statut: m.statut === 'DIPLOME' ? 'SOUTENU' as const : 'EN_COURS' as const,
      dateSoutenance: m.dateSoutenance,
      mention: m.mention,
      ficheSlug: personSlug(m.nom, m.prenom, m.id),
    })),
  ];
}

/** Responsable d'axe : le grade et la photo sont ceux de la fiche chercheur, si elle est connue. */
export function toAxisLead(m: MembreSimpleDto, researchers: Map<number, ResearcherSummary>): AxisLead {
  const r = researchers.get(m.id);
  return r
    ? { slug: r.slug, prenom: r.prenom, nom: r.nom, grade: r.grade, photoUrl: r.photoUrl }
    : { slug: simpleSlug(m), prenom: '', nom: m.nomComplet, grade: '' as GradeCode, photoUrl: null };
}

/**
 * Axe du back → résumé du front. Publications et projets par axe ne sont pas fournis :
 * compteurs à `null` (masqués à l'affichage).
 */
export function toAxisSummary(
  a: AxeDetailDto, researchers: Map<number, ResearcherSummary>, docs: DoctorantPublicDto[], masters: MasterienPublicDto[],
): AxisSummary {
  const counts: AxisCounts = {
    chercheurs: (a.membres ?? []).length,
    doctorants: docs.filter(d => d.axe?.id === a.id && d.statut === 'EN_COURS').length,
    masteriens: masters.filter(m => m.axe?.id === a.id && m.statut === 'EN_COURS').length,
    publications: null,
    projets: null,
  };
  return {
    id: a.id,
    nom: a.nom,
    description: a.description ?? '',
    slug: axisSlug(a),
    acronyme: a.acronyme ?? null,
    imagePrincipale: a.imagePrincipaleUrl ? { url: a.imagePrincipaleUrl, alt: a.nom } : null,
    imageSecondaire: a.imageSecondaireUrl ? { url: a.imageSecondaireUrl, alt: a.nom } : null,
    responsables: (a.responsables ?? []).map(m => toAxisLead(m, researchers)),
    compteurs: counts,
  };
}

/** Statut de validation du workflow (`GET /api/forms/resume`) ; VERROUILLE (campagne close) s'affiche « Validé ». */
export interface FormulaireResumeDto {
  categorie: string; id: number; libelle: string | null;
  statutValidation: 'BROUILLON' | 'SOUMIS' | 'VALIDE' | 'VERROUILLE'; anneeReference: number | null; creePar: string | null;
}

export function toValidation(s: FormulaireResumeDto['statutValidation'] | undefined): ValidationStatus {
  return s === 'VALIDE' || s === 'VERROUILLE' ? 'VALIDE' : s === 'SOUMIS' ? 'SOUMIS' : 'BROUILLON';
}

/** Fiche d'administration (CIN masqué ; le CIN en clair se consulte à la demande). */
export function toAdminDoctorant(d: DoctorantAdminDto, validation: ValidationStatus): AdminStudent {
  return { ...toDoctorant(d, d.etablissement?.nom ?? ''), cin: d.cinMasque, validation };
}

export function toAdminMasterien(d: MasterienAdminDto, validation: ValidationStatus): AdminStudent {
  return { ...toMasterien(d, d.etablissement?.nom ?? ''), cin: d.cinMasque, validation };
}

export { slugify };
