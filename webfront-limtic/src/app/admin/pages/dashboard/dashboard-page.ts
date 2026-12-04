import { ChangeDetectionStrategy, Component, DestroyRef, WritableSignal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of } from 'rxjs';

import { AuditEntry } from '../../../models/audit.model';
import { EventProposal } from '../../../models/event.model';
import { Chercheur } from '../../../models/moderator.model';
import { NewsItem } from '../../../models/news.model';
import { PublicationResponse } from '../../../models/publication.model';
import { Doctorant, Student, isDoctorant } from '../../../models/student.model';
import { AdminService } from '../../../services/admin-service';
import { AuditService } from '../../../services/audit.service';
import { AuthService } from '../../../services/auth-service';
import { NewsService } from '../../../services/news.service';
import { StudentService } from '../../../services/student.service';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { TYPE_LABEL } from '../../../events/event-dates';
import { AdminAccess } from '../../core/admin-access.service';
import { AdminStore } from '../../core/admin-store.service';
import { normalize } from '../../core/admin-search.service';
import { ActivityFeed, ActivityItem } from '../../widgets/activity-feed/activity-feed';
import { ChartCard } from '../../widgets/chart-card/chart-card';
import { DonutCard } from '../../widgets/donut-card/donut-card';
import { PendingCard, PendingRow } from '../../widgets/pending-card/pending-card';
import { StatTile } from '../../widgets/stat-tile/stat-tile';
import {
  PUB_SERIES, activeResearchers, byMonth, byYear, derivedActivity, fromAudit, publicationAxes, researcherAxes,
} from './dashboard-stats';

/** `undefined` : en cours de chargement ; `null` : indisponible. */
type Load<T> = T | null | undefined;

const TODAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatTile, ChartCard, DonutCard, ActivityFeed, PendingCard],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage {
  private readonly store = inject(AdminStore);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly staff = inject(AdminAccess).isStaff();

  protected readonly mode = signal<'year' | 'month'>('year');
  protected readonly busy = signal<ReadonlySet<string>>(new Set());

  private readonly chercheurs = signal<Load<Chercheur[]>>(undefined);
  private readonly doctorants = signal<Load<Doctorant[]>>(undefined);
  private readonly audit = signal<Load<AuditEntry[]>>(undefined);
  /** Actualités proposées par les chercheurs, en attente de validation (administration). */
  private readonly newsPending = signal<Load<NewsItem[]>>(undefined);
  private readonly news = inject(NewsService);

  protected readonly intro = computed(() => {
    const name = this.auth.user()?.prenom;
    const date = TODAY.format(new Date());
    return `${name ? `Bonjour ${name}. ` : ''}Nous sommes le ${date}.`;
  });

  private readonly pubs = computed<Load<PublicationResponse[]>>(() =>
    this.store.publications() ?? (this.store.publicationsFailed() ? null : undefined));
  private readonly validated = computed(() => this.pubs()?.filter(p => p.statut === 'PUBLIEE'));

  protected readonly tiles = computed(() => {
    const pubs = this.pubs();
    const count = (s: string) => (pubs === undefined ? undefined : pubs === null ? null : pubs.filter(p => p.statut === s).length);
    const docs = this.doctorants();
    const ongoing = docs === undefined ? undefined : docs === null ? null : docs.filter(d => d.statut === 'EN_COURS').length;
    if (!this.staff) {
      return [
        { label: 'Mes publications validées', icon: 'check' as const, value: count('PUBLIEE'), hint: '' },
        { label: 'En attente de validation', icon: 'clock' as const, value: count('EN_ATTENTE'), hint: '' },
        { label: 'Rejetées, à corriger', icon: 'alert' as const, value: count('REJETEE'), hint: '' },
        { label: 'Doctorants encadrés', icon: 'cap' as const, value: ongoing, hint: 'Thèses en cours' },
      ];
    }
    const people = this.chercheurs();
    const active = pubs === undefined || people === undefined ? undefined
      : pubs === null || people === null ? null : activeResearchers(people, pubs);
    return [
      { label: 'Publications validées', icon: 'check' as const, value: count('PUBLIEE'), hint: '' },
      { label: 'En attente de validation', icon: 'clock' as const, value: count('EN_ATTENTE'), hint: '' },
      { label: 'Chercheurs actifs', icon: 'users' as const, value: active, hint: 'Au moins une publication' },
      { label: 'Doctorants en cours', icon: 'cap' as const, value: ongoing, hint: '' },
    ];
  });

  protected readonly series = PUB_SERIES;
  protected readonly buckets = computed(() => {
    if (this.mode() === 'year') return byYear(this.validated() ?? []);
    return byMonth(this.pubs() ?? []);
  });
  protected readonly chartSubtitle = computed(() => (this.mode() === 'year'
    ? 'Publications validées, par année de publication et par type'
    : 'Publications déposées ces 12 derniers mois, tous statuts confondus'));

  protected readonly chartEmpty = computed(() => {
    if (this.pubs() === null) return 'Les publications n’ont pas pu être chargées. Vérifiez la connexion au serveur.';
    return this.mode() === 'year' ? 'Aucune publication validée pour le moment.' : 'Aucun dépôt ces 12 derniers mois.';
  });

  protected readonly donut = computed(() => {
    const own = publicationAxes(this.validated() ?? []);
    if (own.length) return { slices: own, caption: 'publications', subtitle: 'Publications validées par axe' };
    if (this.staff) {
      return {
        slices: researcherAxes(this.chercheurs() ?? []),
        caption: 'rattachements',
        subtitle: 'Chercheurs rattachés à chaque axe',
      };
    }
    return { slices: [], caption: '', subtitle: '' };
  });
  protected readonly donutLoading = computed(() => this.pubs() === undefined || (this.staff && this.chercheurs() === undefined));

  protected readonly activity = computed<{ items: ActivityItem[] | null; note: string }>(() => {
    const pubs = this.pubs();
    if (!this.staff) return { items: pubs === undefined ? null : derivedActivity(pubs ?? [], []), note: pubs === null ? 'Indisponible : vos publications n’ont pas pu être chargées.' : '' };
    const audit = this.audit();
    if (audit === undefined) return { items: null, note: '' };
    if (audit) return { items: fromAudit(audit), note: '' };
    if (pubs === undefined || this.chercheurs() === undefined) return { items: null, note: '' };
    return {
      items: derivedActivity(pubs ?? [], this.chercheurs() ?? []),
      note: 'Reconstituée à partir des dépôts : le journal d’audit n’est pas encore disponible.',
    };
  });

  protected readonly pubsFailed = computed(() => this.pubs() === null);

  protected readonly pending = computed<PendingRow[] | null>(() => {
    if (this.pubs() === undefined) return null;
    const pubs: PendingRow[] = this.store.pending().map(p => ({
      key: `pub:${p.id}`, icon: 'file', title: p.titre, kind: 'Publication',
      by: [p.comptePrenom, p.compteNom].filter(Boolean).join(' '),
      date: p.dateCreation,
      link: this.staff ? '/admin/publications' : '/admin/mes-publications',
      query: this.staff ? { vue: 'en-attente', q: p.titre } as Record<string, string> : { q: p.titre },
    }));
    const events: PendingRow[] = this.staff
      ? this.store.proposals().map(e => ({
          key: `ev:${e.id}`, icon: 'calendar', title: e.titre, kind: `Proposition · ${TYPE_LABEL[e.type]}`,
          by: e.proposePar, date: e.soumisLe, link: '/admin/evenements', query: null,
        }))
      : [];
    const news: PendingRow[] = (this.newsPending() ?? []).map(n => ({
      key: `news:${n.id}`, icon: 'file', title: n.titre, kind: 'Actualité',
      by: [n.auteur?.prenom, n.auteur?.nom].filter(Boolean).join(' '), date: n.createdAt,
      link: '/admin/actualites', query: { statut: 'EN_ATTENTE' } as Record<string, string>,
    }));
    return [...pubs, ...events, ...news].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  });

  constructor() {
    const students = inject(StudentService);
    if (this.staff) {
      this.load(inject(AdminService).getChercheurs(), this.chercheurs);
      this.load<Doctorant[]>(students.adminList('doctorants').pipe(map((list: Student[]) => list.filter(isDoctorant))), this.doctorants);
      this.load(inject(AuditService).recent(5), this.audit);
      this.load(this.news.adminList().pipe(map(l => l.filter(n => n.statut === 'EN_ATTENTE'))), this.newsPending);
    } else {
      this.chercheurs.set([]);
      this.audit.set(null);
      this.load<Doctorant[]>(students.list('doctorants').pipe(map(list => this.supervisedBy(list))), this.doctorants);
    }
  }

  protected validate(row: PendingRow): void {
    const [kind, id] = row.key.split(':');
    this.setBusy(row.key, true);
    if (kind === 'pub') {
      const pubId = Number(id);
      this.store.setStatus(pubId, 'PUBLIEE').subscribe({
        next: () => {
          this.setBusy(row.key, false);
          this.toast.success(`Publication validée : « ${row.title} ».`, {
            label: 'Annuler',
            run: () => this.store.setStatus(pubId, 'EN_ATTENTE').subscribe({
              next: () => this.toast.info('Validation annulée.'),
              error: err => this.toast.error(httpErrorMessage(err, 'Impossible d’annuler la validation.')),
            }),
          });
        },
        error: err => {
          this.setBusy(row.key, false);
          this.toast.error(httpErrorMessage(err, 'La validation a échoué. Réessayez.'));
        },
      });
      return;
    }
    if (kind === 'news') {
      const item = this.newsPending()?.find(n => n.id === Number(id));
      if (!item) return this.setBusy(row.key, false);
      this.news.decide(item, 'PUBLIEE', null).subscribe({
        next: () => {
          this.setBusy(row.key, false);
          this.newsPending.update(l => l?.filter(n => n.id !== item.id) ?? l);
          this.toast.success(`Actualité validée et publiée : « ${row.title} ».`);
        },
        error: err => {
          this.setBusy(row.key, false);
          this.toast.error(httpErrorMessage(err, 'La validation a échoué. Réessayez.'));
        },
      });
      return;
    }
    const proposal = this.store.proposals().find(p => p.id === Number(id));
    if (!proposal) return this.setBusy(row.key, false);
    this.decide(proposal, row);
  }

  private decide(proposal: EventProposal, row: PendingRow): void {
    this.store.decideProposal(proposal, 'VALIDEE').subscribe({
      next: () => {
        this.setBusy(row.key, false);
        this.toast.success(`Événement validé : « ${row.title} ».`, {
          label: 'Annuler',
          run: () => this.store.decideProposal(proposal, 'EN_ATTENTE').subscribe({
            next: () => this.toast.info('Validation annulée.'),
            error: err => this.toast.error(httpErrorMessage(err, 'Impossible d’annuler la validation.')),
          }),
        });
      },
      error: err => {
        this.setBusy(row.key, false);
        this.toast.error(httpErrorMessage(err, 'La validation a échoué. Réessayez.'));
      },
    });
  }

  private setBusy(key: string, on: boolean): void {
    this.busy.update(set => {
      const next = new Set(set);
      if (on) next.add(key); else next.delete(key);
      return next;
    });
  }

  private load<T>(source: Observable<T>, target: WritableSignal<Load<T>>): void {
    source.pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef)).subscribe(v => target.set(v));
  }

  /** Doctorants dont le chercheur connecté est directeur ou co-encadrant (correspondance nom + prénom). */
  private supervisedBy(list: Student[]): Doctorant[] {
    const u = this.auth.user();
    if (!u) return [];
    const me = normalize(`${u.prenom} ${u.nom}`);
    const isMe = (s: { prenom: string; nom: string }) => normalize(`${s.prenom} ${s.nom}`) === me;
    return list.filter(isDoctorant).filter(d => d.directeurs.some(isMe) || d.coEncadrants.some(isMe));
  }
}
