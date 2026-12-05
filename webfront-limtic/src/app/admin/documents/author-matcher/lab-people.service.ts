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

  /**
   * Rapprochement sans accents ni casse, quel que soit l'ordre (« Prénom Nom » ou « Nom Prénom »). L'affiliation
   * entre parenthèses et les appels de note sont ignorés : « Karim Methlouthi (LIMTIC)¹ » est reconnu.
   * À défaut, l'initiale du prénom suivie du nom (« S. Belkadhi ») suffit si un seul membre correspond.
   */
  static match(author: string, people: LabPerson[]): LabPerson | null {
    const words = normName(author.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')).split(' ').filter(Boolean);
    if (!words.length) return null;
    const key = [...words].sort().join(' ');
    const exact = people.find(p => normName(p.name).split(' ').sort().join(' ') === key);
    if (exact) return exact;

    const initials = words.filter(w => w.length === 1);
    const rest = words.filter(w => w.length > 1);
    if (!initials.length || !rest.length) return null;
    const candidates = people.filter(p => {
      const parts = normName(p.name).split(' ');
      return rest.every(w => parts.includes(w))
        && initials.every(i => parts.some(part => !rest.includes(part) && part.startsWith(i)));
    });
    return candidates.length === 1 ? candidates[0] : null;
  }
}
