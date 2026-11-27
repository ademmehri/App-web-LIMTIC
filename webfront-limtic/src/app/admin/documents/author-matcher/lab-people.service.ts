import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay } from 'rxjs';

import { Student } from '../../../models/student.model';
import { StudentService } from '../../../services/student.service';
import { MemberOptionsService } from '../../core/member-options.service';

export interface LabPerson {
  key: string;
  name: string;
  photo: string | null;
  kind: 'Chercheur' | 'Doctorant';
  link: string;
  detail: string;
}

export const normName = (s: string) =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z\s-]/g, ' ').replace(/[\s-]+/g, ' ').trim();

/** Chercheurs et doctorants du LIMTIC, pour reconnaître les auteurs d'un document. */
@Injectable({ providedIn: 'root' })
export class LabPeople {
  private readonly members = inject(MemberOptionsService);
  private readonly students = inject(StudentService);
  private cache$: Observable<LabPerson[]> | null = null;

  load(): Observable<LabPerson[]> {
    this.cache$ ??= forkJoin({
      researchers: this.members.load().pipe(map(o => o.researchers), catchError(() => of([]))),
      doctorants: this.students.list('doctorants').pipe(catchError(() => of([] as Student[]))),
    }).pipe(
      map(({ researchers, doctorants }) => [
        ...researchers.map(r => ({
          key: `c-${r.slug}`, name: `${r.prenom} ${r.nom}`, photo: r.photoUrl, kind: 'Chercheur' as const,
          link: `/chercheurs/${r.slug}`, detail: r.axes[0]?.nom ?? r.etablissement,
        })),
        ...doctorants.map(d => ({
          key: `d-${d.slug}`, name: `${d.prenom} ${d.nom}`, photo: d.photoUrl, kind: 'Doctorant' as const,
          link: `/laboratoire/doctorants/${d.slug}`, detail: d.axe?.nom ?? 'Doctorant',
        })),
      ]),
      shareReplay(1),
    );
    return this.cache$;
  }

  /** Rapprochement « Prénom Nom » ou « Nom Prénom », sans accents ni casse. */
  static match(author: string, people: LabPerson[]): LabPerson | null {
    const n = normName(author);
    if (!n) return null;
    return people.find(p => {
      const full = normName(p.name);
      const parts = full.split(' ');
      const inverse = [...parts.slice(1), parts[0]].join(' ');
      return n === full || n === inverse;
    }) ?? null;
  }
}
