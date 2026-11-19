import {
  AdminFields, Student, StudentSupervisor, StudentType, ValidationStatus, isAdminStudent, isDoctorant,
} from '../models/student.model';
import { formatDateFr } from '../researchers/supervisions/supervision-utils';

export { formatDateFr };

export interface TypeWording {
  /** « doctorant » / « mastérien » */
  one: string;
  many: string;
  title: string;
  /** Rôle de l'encadrant principal. */
  supervisor: string;
  /** Nom du paramètre d'URL du filtre encadrant. */
  supervisorParam: 'directeur' | 'encadrant';
  /** Pastille d'un parcours terminé. */
  done: string;
  doneMany: string;
  add: string;
  /** Fiche publique : /laboratoire/doctorants/:slug */
  path: string;
}

export const WORDING: Record<StudentType, TypeWording> = {
  doctorants: {
    one: 'doctorant', many: 'doctorants', title: 'Doctorants', supervisor: 'Directeur', supervisorParam: 'directeur',
    done: 'Soutenue', doneMany: 'Soutenues', add: 'Ajouter un doctorant', path: '/laboratoire/doctorants',
  },
  masteriens: {
    one: 'mastérien', many: 'mastériens', title: 'Mastériens', supervisor: 'Encadrant', supervisorParam: 'encadrant',
    done: 'Diplômé', doneMany: 'Diplômés', add: 'Ajouter un mastérien', path: '/laboratoire/masteriens',
  },
};

export const VALIDATION_LABEL: Record<ValidationStatus, string> = {
  BROUILLON: 'Brouillon',
  SOUMIS: 'Soumis',
  VALIDE: 'Validé',
};

/** Mentions de soutenance en usage dans les universités tunisiennes. */
export const MENTIONS: Record<StudentType, string[]> = {
  doctorants: ['Honorable', 'Très honorable', 'Très honorable avec félicitations du jury'],
  masteriens: ['Passable', 'Assez bien', 'Bien', 'Très bien'],
};

export function typeOf(s: Student): StudentType {
  return isDoctorant(s) ? 'doctorants' : 'masteriens';
}

/** « 1re année », « 2e année »… */
export function yearLabel(n: number): string {
  return `${n}${n === 1 ? 're' : 'e'} année`;
}

export function personName(p: { prenom: string; nom: string }): string {
  return `${p.prenom} ${p.nom}`.trim();
}

/** Directeurs de thèse, ou encadrant du mémoire. */
export function supervisorsOf(s: Student): StudentSupervisor[] {
  return isDoctorant(s) ? s.directeurs : [s.encadrant];
}

export function isDone(s: Student): boolean {
  return s.statut !== 'EN_COURS';
}

/** Accord selon le genre déclaré ; `neutral` quand il n'est pas renseigné. */
export function byGenre(s: Pick<Student, 'genre'>, f: string, m: string, neutral: string): string {
  return s.genre === 'F' ? f : s.genre === 'M' ? m : neutral;
}

/** « Doctorante · 3e année », « Docteur · 2025 », « Mastérien · Promotion 2025-2026 » ; neutre sans genre. */
export function subtitleOf(s: Student): string {
  if (!isDoctorant(s)) return `${byGenre(s, 'Mastérienne', 'Mastérien', 'Mastère de recherche')} · Promotion ${s.promotion}`;
  if (s.statut === 'SOUTENU' && s.dateSoutenance) {
    return `${byGenre(s, 'Docteure', 'Docteur', 'Doctorat obtenu')} · ${s.dateSoutenance.slice(0, 4)}`;
  }
  return `${byGenre(s, 'Doctorante', 'Doctorant', 'Doctorat')} · ${yearLabel(s.anneeThese)}`;
}

/** « Inscrite en 2022 », « Inscrit en 2022 » ou « Inscription en 2022 ». */
export function enrolledLabel(s: Student): string {
  return `${byGenre(s, 'Inscrite', 'Inscrit', 'Inscription')} en ${s.dateInscription.slice(0, 4)}`;
}

/** Pied de carte : « Inscrit en 2022 » ou « Soutenue le 12/06/2025 · Très honorable ». */
export function milestoneOf(s: Student): string {
  if (isDone(s) && s.dateSoutenance) {
    const verb = isDoctorant(s) ? 'Soutenue' : byGenre(s, 'Diplômée', 'Diplômé', 'Mémoire soutenu');
    return `${verb} le ${formatDateFr(s.dateSoutenance)}${s.mention ? ` · ${s.mention}` : ''}`;
  }
  return enrolledLabel(s);
}

export function statusLabel(s: Student): string {
  if (!isDone(s)) return 'En cours';
  return isDoctorant(s) ? 'Soutenue' : byGenre(s, 'Diplômée', 'Diplômé', 'Mémoire soutenu');
}

export function countLabel(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

/** Données d'affichage d'une fiche, partagées par la carte et le tableau. */
export interface StudentRow {
  student: Student;
  type: StudentType;
  name: string;
  subtitle: string;
  status: string;
  done: boolean;
  milestone: string;
  supervisorRole: string;
  supervisors: StudentSupervisor[];
  coEncadrants: StudentSupervisor[];
  /** Fiche publique. */
  link: string[];
  inscriptionYear: string;
  /** Action « Marquer comme soutenu / diplômé », absente si le parcours est terminé. */
  defendLabel: string | null;
  admin: AdminFields | null;
}

export function toRow(s: Student): StudentRow {
  const type = typeOf(s);
  const done = isDone(s);
  return {
    student: s,
    type,
    name: personName(s),
    subtitle: subtitleOf(s),
    status: statusLabel(s),
    done,
    milestone: milestoneOf(s),
    supervisorRole: WORDING[type].supervisor,
    supervisors: supervisorsOf(s),
    coEncadrants: s.coEncadrants,
    link: [WORDING[type].path, s.slug],
    inscriptionYear: s.dateInscription.slice(0, 4),
    defendLabel: done ? null : type === 'doctorants' ? 'Marquer comme soutenu' : 'Marquer comme diplômé',
    admin: isAdminStudent(s) ? { cin: s.cin, validation: s.validation } : null,
  };
}
