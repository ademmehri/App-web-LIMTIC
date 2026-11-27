import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';

import { EventProposal } from '../../models/event.model';
import { PublicationResponse, StatutPublication } from '../../models/publication.model';
import { AdminService } from '../../services/admin-service';
import { ContactService } from '../../services/contact.service';
import { DocumentService } from '../../services/document.service';
import { EventService, ProposalDecision } from '../../services/event.service';
import { PublicationService } from '../../services/publication-service';
import { AdminAccess } from './admin-access.service';
import { NavCounter } from './admin-nav';

/**
 * Données partagées de la session d'administration : publications visibles
 * (toutes pour l'administration, les siennes pour un chercheur) et compteurs du menu.
 */
@Injectable({ providedIn: 'root' })
export class AdminStore {
  private readonly access = inject(AdminAccess);
  private readonly admin = inject(AdminService);
  private readonly mine = inject(PublicationService);
  private readonly contact = inject(ContactService);
  private readonly events = inject(EventService);
  private readonly documents = inject(DocumentService);

  /** `null` tant que non chargé ou si le chargement a échoué. */
  readonly publications = signal<PublicationResponse[] | null>(null);
  readonly publicationsFailed = signal(false);
  readonly unreadMessages = signal(0);
  /** Propositions d'événements des chercheurs (administration uniquement). */
  readonly proposals = signal<EventProposal[]>([]);

  readonly pending = computed(() => (this.publications() ?? []).filter(p => p.statut === 'EN_ATTENTE'));

  readonly counters = computed<Record<NavCounter, number>>(() => {
    const pending = this.pending().length;
    const staff = this.access.isStaff();
    return {
      pendingPublications: staff ? pending : 0,
      myPendingPublications: staff ? 0 : pending,
      unreadMessages: this.unreadMessages(),
      documentsToReview: this.documents.toReview(),
    };
  });

  refresh(): void {
    this.loadPublications().subscribe();
    this.documents.refresh();
    if (this.access.isStaff()) {
      this.contact.counters().pipe(
        map(c => c.nonLus),
        catchError(() => this.contact.messages().pipe(map(list => list.filter(m => !m.lu && !m.archive).length))),
        catchError(() => of(0)),
      ).subscribe(n => this.unreadMessages.set(n));
      this.events.proposals().pipe(catchError(() => of([] as EventProposal[]))).subscribe(list => this.proposals.set(list));
    } else {
      this.unreadMessages.set(0);
      this.proposals.set([]);
    }
  }

  loadPublications(): Observable<PublicationResponse[] | null> {
    const source: Observable<PublicationResponse[]> = this.access.isStaff() ? this.admin.getPublications() : this.mine.mesPublications();
    return source.pipe(
      map(list => list ?? []),
      tap(list => { this.publications.set(list); this.publicationsFailed.set(false); }),
      catchError(() => { this.publicationsFailed.set(true); return of(null); }),
    );
  }

  /**
   * PATCH /api/admin/publications/{id}/statut. `motif` est envoyé pour les rejets ;
   * le back l'ignore tant que ChangerStatutRequest ne le déclare pas.
   */
  setStatus(id: number, statut: StatutPublication, motif?: string): Observable<void> {
    return this.admin.changeStatutPublication(id, statut, motif).pipe(
      tap(() => this.publications.update(list => list?.map(p => (p.id === id ? { ...p, statut } : p)) ?? null)),
      map(() => undefined),
    );
  }

  decideProposal(p: EventProposal, statut: ProposalDecision): Observable<void> {
    return this.events.decideProposal(p, statut).pipe(
      tap(() => this.proposals.update(list => (statut === 'EN_ATTENTE'
        ? (list.some(x => x.id === p.id) ? list : [p, ...list])
        : list.filter(x => x.id !== p.id)))),
    );
  }
}
