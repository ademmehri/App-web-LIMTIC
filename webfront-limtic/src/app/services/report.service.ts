import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, delay, forkJoin, from, map, of, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  ActivityWeek, CampaignStatus, ReminderRequest, ReportCampaign, ReportChecks, ReportEvent, ReportProgress, ReportSummary,
  ReportTask, ReportVersion, SectionCode,
} from '../models/report.model';
import { AdminStudent, Doctorant, Masterien } from '../models/student.model';
import { RuleSources, computeSummary } from '../report/report-rules';
import { ResearcherService } from './researcher.service';
import { StudentService } from './student.service';
import { CadreService } from './cadre.service';
import { EventService } from './event.service';
import { ProjectService } from './project.service';
import { HomeDataService } from './home-data.service';

type MockModule = typeof import('../mocks/report.mock');

/** Erreur des écrans du rapport tant que le back n'expose pas /api/report. */
export class ReportUnavailableError extends Error {
  constructor() { super('report-api-unavailable'); }
}

/**
 * Rapport d'activité annuel.
 * - `environment.useMocks` : données fictives de `src/app/mocks/report.mock.ts` ;
 * - `environment.reportApi` : endpoints /api/report/… ;
 * - sinon : seul le récapitulatif est disponible, calculé dans le navigateur à partir des données
 *   existantes (membres, étudiants, cadres, événements, projets, publications) ; le reste est indisponible.
 */
@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly http = inject(HttpClient);
  private readonly researchers = inject(ResearcherService);
  private readonly students = inject(StudentService);
  private readonly cadres = inject(CadreService);
  private readonly events = inject(EventService);
  private readonly projects = inject(ProjectService);
  private readonly homeData = inject(HomeDataService);
  private readonly api = `${environment.apiUrl}/report`;

  readonly available = environment.useMocks || environment.reportApi;

  /** GET /api/report/campaigns */
  campaigns(): Observable<ReportCampaign[]> {
    return this.fromMock(m => m.mockCampaigns()) ?? this.remote(() => this.http.get<ReportCampaign[]>(`${this.api}/campaigns`));
  }

  /** POST /api/report/campaigns { annee } — crée la campagne au statut PREPARATION. */
  createCampaign(year: number): Observable<ReportCampaign> {
    return this.fromMock(m => m.mockCreateCampaign(year)) ?? this.remote(() => this.http.post<ReportCampaign>(`${this.api}/campaigns`, { annee: year }));
  }

  /** PATCH /api/report/campaigns/{year}/status { statut, motif } — motif obligatoire pour rouvrir. */
  setStatus(year: number, statut: CampaignStatus, motif: string | null): Observable<ReportCampaign> {
    return this.fromMock(m => m.mockSetCampaignStatus(year, statut, motif))
      ?? this.remote(() => this.http.patch<ReportCampaign>(`${this.api}/campaigns/${year}/status`, { statut, motif }));
  }

  /** GET /api/report/{year}/progress — `me` : nom du compte connecté (lignes « à moi »). */
  progress(year: number, me: string): Observable<ReportProgress> {
    return this.fromMock(m => m.mockProgress(year, me)) ?? this.remote(() => this.http.get<ReportProgress>(`${this.api}/${year}/progress`));
  }

  /** GET /api/report/{year}/checks */
  checks(year: number): Observable<ReportChecks> {
    return this.fromMock(m => m.mockChecks(year)) ?? this.remote(() => this.http.get<ReportChecks>(`${this.api}/${year}/checks`));
  }

  /** GET /api/report/{year}/activity */
  activity(year: number): Observable<ActivityWeek[]> {
    return this.fromMock(m => m.mockActivity(year)) ?? this.remote(() => this.http.get<ActivityWeek[]>(`${this.api}/${year}/activity`));
  }

  /** GET /api/report/{year}/summary — sans endpoint : aperçu calculé dans le navigateur. */
  summary(year: number): Observable<ReportSummary> {
    const mock = this.fromMock(m => m.mockSummary(year));
    if (mock) return mock;
    if (environment.reportApi) return this.http.get<ReportSummary>(`${this.api}/${year}/summary`);
    return this.previewSources().pipe(map(s => ({ annee: year, valeurs: computeSummary(year, s), precedent: null, source: 'apercu' as const })));
  }

  /** GET /api/report/{year}/tasks?role= — `mine` : seulement les lignes du compte connecté (chercheur). */
  tasks(year: number, mine: string | null): Observable<ReportTask[]> {
    return this.fromMock(m => m.mockTasks(year, mine))
      ?? this.remote(() => this.http.get<ReportTask[]>(`${this.api}/${year}/tasks`, { params: { role: mine ? 'chercheur' : 'admin' } }));
  }

  /** PATCH /api/report/{year}/sections/{code} { neant } */
  setNeant(year: number, code: SectionCode, neant: boolean): Observable<ReportProgress> {
    return this.fromMock(m => m.mockSetNeant(year, code, neant))
      ?? this.remote(() => this.http.patch<ReportProgress>(`${this.api}/${year}/sections/${code}`, { neant }));
  }

  /** POST /api/report/{year}/reminders */
  reminders(year: number, r: ReminderRequest): Observable<{ envoyes: number }> {
    return this.fromMock(m => m.mockReminders(year, r)) ?? this.remote(() => this.http.post<{ envoyes: number }>(`${this.api}/${year}/reminders`, r));
  }

  /** GET /api/report/{year}/versions */
  versions(year: number): Observable<ReportVersion[]> {
    return this.fromMock(m => m.mockVersions(year)) ?? this.remote(() => this.http.get<ReportVersion[]>(`${this.api}/${year}/versions`));
  }

  /** Activité récente du rapport (journal filtré sur l'entité RAPPORT côté back). */
  recent(year: number): Observable<ReportEvent[]> {
    return this.fromMock(m => m.mockEvents(year)) ?? this.remote(() => this.http.get<ReportEvent[]>(`${this.api}/${year}/events`));
  }

  /** Sources de l'aperçu : chaque source indisponible vaut `null` (chiffre « — »). */
  private previewSources(): Observable<RuleSources> {
    const safe = <T>(o: Observable<T>) => o.pipe(catchError(() => of(null)));
    const validated = <T extends AdminStudent>(l: T[]) => l.filter(s => s.validation === 'VALIDE');
    return forkJoin({
      chercheurs: safe(this.researchers.list()),
      doctorants: safe(this.students.adminList('doctorants')),
      masteriens: safe(this.students.adminList('masteriens')),
      cadres: safe(this.cadres.list()),
      publications: safe(this.homeData.publications()),
      evenements: safe(this.events.adminList()),
      projets: safe(this.projects.adminList()),
    }).pipe(map(s => ({
      chercheurs: s.chercheurs,
      doctorants: s.doctorants ? (validated(s.doctorants) as (Doctorant & AdminStudent)[]) : null,
      masteriens: s.masteriens ? (validated(s.masteriens) as (Masterien & AdminStudent)[]) : null,
      cadres: s.cadres,
      publications: s.publications?.filter(p => p.statut === 'PUBLIEE').map(p => ({
        annee: p.anneePublication, type: p.type ?? null, indexee: p.classement ? p.classement.systeme === 'SJR' : null,
      })) ?? null,
      evenements: s.evenements,
      conventions: null,
      projets: s.projets,
    })));
  }

  private remote<T>(call: () => Observable<T>): Observable<T> {
    return environment.reportApi ? call() : throwError(() => new ReportUnavailableError());
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/report.mock')).pipe(map(pick), delay(300));
  }
}
