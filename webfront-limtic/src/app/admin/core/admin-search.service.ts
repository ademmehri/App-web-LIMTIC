import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay } from 'rxjs';

import { Chercheur } from '../../models/moderator.model';
import { LabEvent } from '../../models/event.model';
import { AdminStudent } from '../../models/student.model';
import { AdminService } from '../../services/admin-service';
import { EventService } from '../../services/event.service';
import { StudentService } from '../../services/student.service';
import { IconName } from '../../shared/icon/icon';
import { AdminAccess } from './admin-access.service';
import { flatMenu } from './admin-nav';
import { AdminStore } from './admin-store.service';

export type SearchGroup = 'Pages' | 'Membres' | 'Publications' | 'Événements';

export interface SearchHit {
  key: string;
  group: SearchGroup;
  icon: IconName;
  label: string;
  detail: string;
  link: string;
  query: Record<string, string> | null;
  haystack: string;
}

export const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

interface Sources {
  chercheurs: Chercheur[];
  doctorants: AdminStudent[];
  events: LabEvent[];
}

/**
 * Recherche globale (Ctrl+K) sur les pages, membres, publications et événements.
 * Filtrage côté client en attendant GET /api/admin/recherche?q=.
 */
@Injectable({ providedIn: 'root' })
export class AdminSearch {
  private readonly access = inject(AdminAccess);
  private readonly store = inject(AdminStore);
  private readonly admin = inject(AdminService);
  private readonly students = inject(StudentService);
  private readonly events = inject(EventService);

  private cache: { staff: boolean; sources$: Observable<Sources> } | null = null;

  index(): Observable<SearchHit[]> {
    const staff = this.access.isStaff();
    if (!this.cache || this.cache.staff !== staff) {
      const empty: Sources = { chercheurs: [], doctorants: [], events: [] };
      const sources$ = staff
        ? forkJoin({
            chercheurs: this.admin.getChercheurs().pipe(catchError(() => of([] as Chercheur[]))),
            doctorants: this.students.adminList('doctorants').pipe(catchError(() => of([] as AdminStudent[]))),
            events: this.events.adminList().pipe(catchError(() => of([] as LabEvent[]))),
          })
        : of(empty);
      this.cache = { staff, sources$: sources$.pipe(shareReplay(1)) };
    }
    return this.cache.sources$.pipe(map(s => this.build(s, staff)));
  }

  private build(s: Sources, staff: boolean): SearchHit[] {
    const hit = (h: Omit<SearchHit, 'haystack'>, ...extra: string[]): SearchHit =>
      ({ ...h, haystack: normalize([h.label, h.detail, ...extra].join(' ')) });

    const pages = flatMenu(this.access.role()).map(i => hit({
      key: `page:${i.link}`, group: 'Pages', icon: i.icon, label: i.label, detail: 'Aller à la page', link: i.link, query: null,
    }));
    const pubLink = staff ? '/admin/publications' : '/admin/mes-publications';
    const pubs = (this.store.publications() ?? []).map(p => hit({
      key: `pub:${p.id}`, group: 'Publications', icon: 'file', label: p.titre,
      detail: [p.anneePublication, [p.comptePrenom, p.compteNom].filter(Boolean).join(' ')].filter(Boolean).join(' · '),
      link: pubLink, query: { q: p.titre },
    }, p.doi ?? '', ...(p.motsCles ?? [])));
    const researchers = s.chercheurs.map(c => {
      const name = `${c.compte?.prenom ?? ''} ${c.compte?.nom ?? ''}`.trim();
      return hit({
        key: `ch:${c.id}`, group: 'Membres', icon: 'user', label: name, detail: `Chercheur · ${c.institution ?? ''}`,
        link: '/admin/chercheurs', query: { q: name },
      }, c.compte?.email ?? '');
    });
    const phd = s.doctorants.map(d => {
      const name = `${d.prenom} ${d.nom}`;
      return hit({ key: `doc:${d.id}`, group: 'Membres', icon: 'cap', label: name, detail: 'Doctorant', link: '/admin/doctorants', query: { q: name } }, d.sujet);
    });
    const events = s.events.map(e => hit({
      key: `ev:${e.id}`, group: 'Événements', icon: 'calendar', label: e.titre,
      detail: new Date(e.debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
      link: '/admin/evenements', query: { q: e.titre },
    }, e.lieu ?? ''));
    return [...pages, ...researchers, ...phd, ...pubs, ...events];
  }
}
