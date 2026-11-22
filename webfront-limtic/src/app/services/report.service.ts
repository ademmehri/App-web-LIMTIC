import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, delay, forkJoin, from, map, of, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  ActivityWeek, AttentionPoint, BudgetForm, BudgetLine, RecordDetail, ResumeForm, SectionRow, CampaignSettings, CampaignStatus, CampaignTask, CarryOverPreview, RecordPage, ReminderRequest,
  ReportCampaign, ReportCampaignDetail, ReportChecks, ReportEvent, ReportProgress, ReportRecord, ReportSummary, ReportTask,
  ReportVersion, SectionCode, TransitionCheck,
} from '../models/report.model';
import { CampaignRights } from '../report/campaign-rules';
import { AdminStudent, Doctorant, Masterien } from '../models/student.model';
import { RuleSources, computeSummary } from '../report/report-rules';
import { ResearcherService } from './researcher.service';
import { StudentService } from './student.service';
import { CadreService } from './cadre.service';
import { EventService } from './event.service';
import { ProjectService } from './project.service';
import { HomeDataService } from './home-data.service';

type MockModule = typeof import('../mocks/report.mock');
type CampaignMock = typeof import('../mocks/report-campaign.mock');
type FormsMock = typeof import('../mocks/report-forms.mock');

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

  /**
   * PATCH /api/report/campaigns/{year}/status { statut, motif, force } — motif obligatoire pour rouvrir et pour
   * forcer un passage dont les conditions ne sont pas remplies.
   */
  setStatus(year: number, statut: CampaignStatus, motif: string | null, force = false): Observable<ReportCampaignDetail> {
    return this.fromCampaignMock(m => m.mockSetStatus(year, statut, motif, force))
      ?? this.remote(() => this.http.patch<ReportCampaignDetail>(`${this.api}/campaigns/${year}/status`, { statut, motif, force }));
  }

  /** GET /api/report/campaigns/{year} — dates, responsables, relances, historique des étapes, réunions. */
  campaign(year: number): Observable<ReportCampaignDetail> {
    return this.fromCampaignMock(m => m.mockCampaignDetail(year)) ?? this.remote(() => this.http.get<ReportCampaignDetail>(`${this.api}/campaigns/${year}`));
  }

  /** GET /api/report/campaigns/{year}/transition-checks */
  transitionChecks(year: number): Observable<TransitionCheck[]> {
    return this.fromCampaignMock(m => m.mockTransitionChecks(year))
      ?? this.remote(() => this.http.get<TransitionCheck[]>(`${this.api}/campaigns/${year}/transition-checks`));
  }

  /** PUT /api/report/campaigns/{year}/settings */
  saveSettings(year: number, settings: CampaignSettings): Observable<ReportCampaignDetail> {
    return this.fromCampaignMock(m => m.mockSaveSettings(year, settings))
      ?? this.remote(() => this.http.put<ReportCampaignDetail>(`${this.api}/campaigns/${year}/settings`, settings));
  }

  /** POST /api/report/campaigns/{year}/carry-over { apercu } — reprise des données permanentes de l'année précédente. */
  carryOver(year: number, apercu: boolean): Observable<CarryOverPreview> {
    return this.fromCampaignMock(m => m.mockCarryOver(year, apercu))
      ?? this.remote(() => this.http.post<CarryOverPreview>(`${this.api}/campaigns/${year}/carry-over`, { apercu }));
  }

  /** GET /api/report/{year}/records?mine= — un chercheur ne reçoit que ses lignes. */
  records(year: number, me: string, mine: boolean): Observable<RecordPage> {
    return this.fromCampaignMock(m => m.mockRecords(year, me, mine))
      ?? this.remote(() => this.http.get<RecordPage>(`${this.api}/${year}/records`, { params: { mine, size: 1000 } }));
  }

  /** PATCH /api/report/{year}/records/{id}/status { etat, motif } — motif obligatoire pour un rejet. */
  setRecordStatus(year: number, id: string, etat: 'BROUILLON' | 'SOUMIS' | 'VALIDE' | 'REJETE', motif: string | null, actor = ''): Observable<ReportRecord> {
    return this.fromCampaignMock(m => m.mockSetRecordStatus(year, id, etat, motif, actor || undefined))
      ?? this.remote(() => this.http.patch<ReportRecord>(`${this.api}/${year}/records/${encodeURIComponent(id)}/status`, { etat, motif }));
  }

  /** GET /api/report/{year}/sections/{code}/records?mine= — lignes d'une rubrique avec les cellules du tableau du rapport. */
  sectionRows(year: number, code: SectionCode, me: string, mine: boolean): Observable<SectionRow[]> {
    return this.fromFormsMock(m => m.mockSectionRows(year, code, me, mine))
      ?? this.remote(() => this.http.get<SectionRow[]>(`${this.api}/${year}/sections/${code}/records`, { params: { mine } }));
  }

  /** GET /api/report/{year}/records/{id} (ligne, problèmes) et /history (historique), réunis par le serveur. */
  recordDetail(year: number, id: string, me: string): Observable<RecordDetail> {
    return this.fromFormsMock(m => m.mockRecordDetail(year, id, me))
      ?? this.remote(() => this.http.get<RecordDetail>(`${this.api}/${year}/records/${encodeURIComponent(id)}`));
  }

  /** POST /api/forms/{code} (création) ou PUT /api/forms/{code}/{id} : rubriques propres au rapport. */
  saveFormRecord(year: number, code: SectionCode, valeurs: Record<string, string | null>, id: string | null, me: string): Observable<SectionRow> {
    const body = { annee: year, valeurs };
    return this.fromFormsMock(m => m.mockSaveFormRecord(year, code, valeurs, id, me))
      ?? this.remote(() => (id
        ? this.http.put<SectionRow>(`${environment.apiUrl}/forms/${code}/${encodeURIComponent(id)}`, body)
        : this.http.post<SectionRow>(`${environment.apiUrl}/forms/${code}`, body)));
  }

  /** DELETE /api/forms/{code}/{id} */
  deleteFormRecord(year: number, code: SectionCode, id: string): Observable<void> {
    return this.fromFormsMock(m => m.mockDeleteFormRecord(year, id))
      ?? this.remote(() => this.http.delete<void>(`${environment.apiUrl}/forms/${code}/${encodeURIComponent(id)}`, { params: { annee: year } }));
  }

  /** GET /api/forms/F2?annee= */
  resume(year: number): Observable<ResumeForm> {
    return this.fromFormsMock(m => m.mockResume(year)) ?? this.remote(() => this.http.get<ResumeForm>(`${environment.apiUrl}/forms/F2`, { params: { annee: year } }));
  }

  /** PUT /api/forms/F2 { annee, historique, thematiques, bilan, soumettre } */
  saveResume(year: number, form: Pick<ResumeForm, 'historique' | 'thematiques' | 'bilan'>, submit: boolean, me: string): Observable<ResumeForm> {
    return this.fromFormsMock(m => m.mockSaveResume(year, form, submit, me))
      ?? this.remote(() => this.http.put<ResumeForm>(`${environment.apiUrl}/forms/F2`, { annee: year, ...form, soumettre: submit }));
  }

  /** GET /api/forms/F18?annee= */
  budget(year: number): Observable<BudgetForm> {
    return this.fromFormsMock(m => m.mockBudget(year)) ?? this.remote(() => this.http.get<BudgetForm>(`${environment.apiUrl}/forms/F18`, { params: { annee: year } }));
  }

  /** PUT /api/forms/F18 { annee, lignes, soumettre } */
  saveBudget(year: number, lignes: BudgetLine[], submit: boolean, me: string): Observable<BudgetForm> {
    return this.fromFormsMock(m => m.mockSaveBudget(year, lignes, submit, me))
      ?? this.remote(() => this.http.put<BudgetForm>(`${environment.apiUrl}/forms/F18`, { annee: year, lignes, soumettre: submit }));
  }

  /** POST /api/report/{year}/records/bulk-status { ids, etat, motif } — motif commun obligatoire pour un rejet. */
  bulkStatus(year: number, ids: string[], etat: 'VALIDE' | 'REJETE', motif: string | null, actor = ''): Observable<{ traites: number }> {
    return this.fromFormsMock(m => m.mockBulkStatus(year, ids, etat, motif, actor))
      ?? this.remote(() => this.http.post<{ traites: number }>(`${this.api}/${year}/records/bulk-status`, { ids, etat, motif }));
  }

  /** POST /api/report/{year}/records/bulk-validate { ids } */
  bulkValidate(year: number, ids: string[]): Observable<{ valides: number }> {
    return this.fromCampaignMock(m => m.mockBulkValidate(year, ids))
      ?? this.remote(() => this.http.post<{ valides: number }>(`${this.api}/${year}/records/bulk-validate`, { ids }));
  }

  /** GET /api/report/{year}/alerts */
  alerts(year: number): Observable<AttentionPoint[]> {
    return this.fromCampaignMock(m => m.mockAlerts(year)) ?? this.remote(() => this.http.get<AttentionPoint[]>(`${this.api}/${year}/alerts`));
  }

  /** GET /api/report/{year}/my-tasks — tâches du compte connecté (le serveur connaît son rôle). */
  campaignTasks(year: number, me: string, rights: CampaignRights): Observable<CampaignTask[]> {
    return this.fromCampaignMock(m => m.mockCampaignTasks(year, me, rights))
      ?? this.remote(() => this.http.get<CampaignTask[]>(`${this.api}/${year}/my-tasks`));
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
  setNeant(year: number, code: SectionCode, neant: boolean, motif: string | null = null): Observable<ReportProgress> {
    return this.fromMock(m => m.mockSetNeant(year, code, neant, motif))
      ?? this.remote(() => this.http.patch<ReportProgress>(`${this.api}/${year}/sections/${code}`, { neant, motif }));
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

  private fromFormsMock<T>(pick: (m: FormsMock) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/report-forms.mock')).pipe(map(pick), delay(250));
  }

  private fromCampaignMock<T>(pick: (m: CampaignMock) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/report-campaign.mock')).pipe(map(pick), delay(250));
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/report.mock')).pipe(map(pick), delay(300));
  }
}
