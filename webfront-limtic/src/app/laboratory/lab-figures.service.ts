import { Injectable, inject } from '@angular/core';
import { Observable, catchError, combineLatest, map, of, shareReplay, startWith } from 'rxjs';

import { AxisService } from '../services/axis.service';
import { HomeDataService } from '../services/home-data.service';
import { ProjectService } from '../services/project.service';
import { ResearcherService } from '../services/researcher.service';
import { StudentService } from '../services/student.service';
import { Doctorant } from '../models/student.model';

export interface LabFigureView {
  key: string;
  label: string;
  /** `null` : donnée non fournie par l'API, le chiffre est masqué (jamais de valeur par défaut). */
  value: number | null;
}

const safe = <T>(o: Observable<T>) => o.pipe(map(v => v as T | null), catchError(() => of(null)), startWith(undefined));

/**
 * Chiffres clés du laboratoire, tous calculés à partir des API existantes.
 * Émet `null` tant que le chargement n'est pas terminé.
 */
@Injectable({ providedIn: 'root' })
export class LabFiguresService {
  private readonly researchers = inject(ResearcherService);
  private readonly students = inject(StudentService);
  private readonly home = inject(HomeDataService);
  private readonly projects = inject(ProjectService);
  private readonly axes = inject(AxisService);
  private cache$: Observable<LabFigureView[] | null> | null = null;

  /** Version complète (page /laboratoire) : 4 chiffres de base, puis axes, thèses soutenues, pays partenaires. */
  figures(): Observable<LabFigureView[] | null> {
    this.cache$ ??= combineLatest([
      safe(this.researchers.list().pipe(map(l => l.filter(r => r.statut === 'ACTIF').length))),
      safe(this.students.list('doctorants') as Observable<Doctorant[]>),
      safe(this.home.publications().pipe(map(l => l.length))),
      safe(this.projects.count()),
      safe(this.axes.list().pipe(map(o => o.axes.length))),
      safe(this.projects.stats().pipe(map(s => s.paysPartenaires))),
    ]).pipe(
      map(([chercheurs, doctorants, publications, projets, axes, pays]) => {
        if ([chercheurs, doctorants, publications, projets, axes, pays].some(v => v === undefined)) return null;
        const docs = doctorants ?? null;
        const soutenues = docs ? docs.filter(d => d.statut === 'SOUTENU').length : null;
        return [
          { key: 'chercheurs', label: 'Chercheurs', value: chercheurs ?? null },
          { key: 'doctorants', label: 'Doctorants', value: docs ? docs.filter(d => d.statut === 'EN_COURS').length : null },
          { key: 'publications', label: 'Publications', value: publications ?? null },
          { key: 'projets', label: 'Projets', value: projets ?? null },
          { key: 'axes', label: 'Axes de recherche', value: axes ?? null },
          { key: 'theses', label: 'Thèses soutenues', value: soutenues || null },
          { key: 'pays', label: 'Pays partenaires', value: pays ?? null },
        ];
      }),
      shareReplay(1),
    );
    return this.cache$;
  }
}
