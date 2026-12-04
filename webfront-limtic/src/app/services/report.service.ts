import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, concat, delay, filter, forkJoin, from, interval, map, of, take, throwError } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  ActivityWeek, AttentionPoint, BudgetForm, BudgetLine, RecordDetail, ResumeForm, SectionRow, CampaignSettings, CampaignStatus, CampaignTask, CarryOverPreview, RecordPage, ReminderRequest,
  ReportCampaign, ReportCampaignDetail, ReportChecks, ReportEvent, ReportProgress, ReportRecord, ReportSummary, ReportTask,
  ReportVersion, SectionCode, TransitionCheck, ReportChecksDetail, ReportSummaryDetail, ReportPreviewData, ReportVersionDetail,
  GenerateRequest, GenerationTask, FileFormat, SignedLink, DownloadEvent,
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
type ChecksMock = typeof import('../mocks/report-checks.mock');
type FilesMock = typeof import('../mocks/report-files.mock');

/** Envoi d'un fichier : progression (0 à 100), puis la réponse du serveur. */
export type UploadEvent<T> = { kind: 'progress'; value: number } | { kind: 'done'; body: T };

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
      ?? this.remoteGroup(environment.reportSectionsApi, () => this.http.get<SectionRow[]>(`${this.api}/${year}/sections/${code}/records`, { params: { mine } }));
  }

  /** GET /api/report/{year}/records/{id} (ligne, problèmes) et /history (historique), réunis par le serveur. */
  recordDetail(year: number, id: string, me: string): Observable<RecordDetail> {
    return this.fromFormsMock(m => m.mockRecordDetail(year, id, me))
      ?? this.remoteGroup(environment.reportSectionsApi, () => this.http.get<RecordDetail>(`${this.api}/${year}/records/${encodeURIComponent(id)}`));
  }

  /** POST /api/forms/{code} (création) ou PUT /api/forms/{code}/{id} : rubriques propres au rapport. */
  saveFormRecord(year: number, code: SectionCode, valeurs: Record<string, string | null>, id: string | null, me: string): Observable<SectionRow> {
    const body = { annee: year, valeurs };
    return this.fromFormsMock(m => m.mockSaveFormRecord(year, code, valeurs, id, me))
      ?? this.remoteGroup(environment.reportSectionsApi, () => (id
        ? this.http.put<SectionRow>(`${environment.apiUrl}/forms/${code}/${encodeURIComponent(id)}`, body)
        : this.http.post<SectionRow>(`${environment.apiUrl}/forms/${code}`, body)));
  }

  /** DELETE /api/forms/{code}/{id} */
  deleteFormRecord(year: number, code: SectionCode, id: string): Observable<void> {
    return this.fromFormsMock(m => m.mockDeleteFormRecord(year, id))
      ?? this.remoteGroup(environment.reportSectionsApi, () => this.http.delete<void>(`${environment.apiUrl}/forms/${code}/${encodeURIComponent(id)}`, { params: { annee: year } }));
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

  // ── Contrôles ──────────────────────────────────────────────────────

  /** GET /api/report/{year}/checks/details — résultat de chaque contrôle, rubrique par rubrique. */
  checksDetail(year: number): Observable<ReportChecksDetail> {
    return this.fromChecksMock(m => m.mockChecksDetail(year)) ?? this.remoteGroup(environment.reportChecksApi, () => this.http.get<ReportChecksDetail>(`${this.api}/${year}/checks/details`));
  }

  /** POST /api/report/{year}/checks/run */
  runChecks(year: number): Observable<ReportChecksDetail> {
    return this.fromChecksMock(m => m.mockRunChecks(year), 900) ?? this.remoteGroup(environment.reportChecksApi, () => this.http.post<ReportChecksDetail>(`${this.api}/${year}/checks/run`, {}));
  }

  /** PATCH /api/report/{year}/checks/{id}/ignore { motif } — `motif` nul : l'avertissement est rétabli. */
  ignoreCheck(year: number, id: string, motif: string | null): Observable<ReportChecksDetail> {
    return this.fromChecksMock(m => m.mockIgnoreCheck(year, id, motif))
      ?? this.remoteGroup(environment.reportChecksApi, () => this.http.patch<ReportChecksDetail>(`${this.api}/${year}/checks/${encodeURIComponent(id)}/ignore`, { motif }));
  }

  // ── Récapitulatif et aperçu ────────────────────────────────────────

  /** GET /api/report/{year}/summary?detail=true — sans endpoint : valeurs de l'aperçu, sans liste d'éléments. */
  summaryDetail(year: number): Observable<ReportSummaryDetail> {
    const mock = this.fromChecksMock(m => m.mockSummaryDetail(year));
    if (mock) return mock;
    if (environment.reportApi) return this.http.get<ReportSummaryDetail>(`${this.api}/${year}/summary`, { params: { detail: true } });
    return this.summary(year).pipe(map(s => ({ ...s, lignes: [], axes: null, calculeLe: new Date().toISOString() })));
  }

  /** GET /api/report/{year}/summary/export?format=csv|xlsx */
  summaryExport(year: number, format: 'csv' | 'xlsx'): Observable<Blob> {
    return this.remoteGroup(environment.reportPreviewApi, () => this.http.get(`${this.api}/${year}/summary/export`, { params: { format }, responseType: 'blob' }));
  }

  /** GET /api/report/{year}/preview?format=json — données validées du document. */
  previewData(year: number): Observable<ReportPreviewData> {
    return this.fromChecksMock(m => m.mockPreviewData(year)) ?? this.remoteGroup(environment.reportPreviewApi, () => this.http.get<ReportPreviewData>(`${this.api}/${year}/preview`, { params: { format: 'json' } }));
  }

  /** GET /api/report/{year}/preview.pdf?cin= — aperçu PDF produit par le serveur (`environment.reportPreviewPdf`). */
  previewPdf(year: number, withCin: boolean): Observable<Blob> {
    return this.remoteGroup(environment.reportPreviewApi, () => this.http.get(`${this.api}/${year}/preview.pdf`, { params: { cin: withCin }, responseType: 'blob' }));
  }

  // ── Versions, génération, téléchargements ──────────────────────────

  /** GET /api/report/{year}/versions?detail=true — le serveur retire les versions avec CIN si le rôle ne le permet pas. */
  versionDetails(year: number, me: string, canCin: boolean): Observable<ReportVersionDetail[]> {
    return this.fromFilesMock(m => m.mockVersionDetails(year, me, canCin))
      ?? this.remote(() => this.http.get<ReportVersionDetail[]>(`${this.api}/${year}/versions`, { params: { detail: true } }));
  }

  /** POST /api/report/{year}/generate { formats, final, withCin } → identifiant de tâche. */
  generate(year: number, req: GenerateRequest, me: string): Observable<{ tacheId: string }> {
    return this.fromFilesMock(m => m.mockGenerate(year, req, me)) ?? this.remote(() => this.http.post<{ tacheId: string }>(`${this.api}/${year}/generate`, req));
  }

  /** GET /api/report/tasks/{id} */
  task(id: string): Observable<GenerationTask> {
    return this.fromFilesMock(m => m.mockTask(id), 120) ?? this.remote(() => this.http.get<GenerationTask>(`${this.api}/tasks/${encodeURIComponent(id)}`));
  }

  /** DELETE /api/report/tasks/{id} */
  cancelTask(id: string): Observable<GenerationTask> {
    return this.fromFilesMock(m => m.mockCancelTask(id)) ?? this.remote(() => this.http.delete<GenerationTask>(`${this.api}/tasks/${encodeURIComponent(id)}`));
  }

  /** POST /api/report/tasks/{id}/files/{format}/retry */
  retryFile(id: string, format: FileFormat): Observable<GenerationTask> {
    return this.fromFilesMock(m => m.mockRetryFile(id, format))
      ?? this.remote(() => this.http.post<GenerationTask>(`${this.api}/tasks/${encodeURIComponent(id)}/files/${format}/retry`, {}));
  }

  /** GET /api/report/files/{id}/download — lien signé valable 10 minutes ; 403 sans accès à la version. */
  downloadLink(fileId: number, me: string, canCin: boolean): Observable<SignedLink> {
    return this.fromFilesMock(m => m.mockDownload(fileId, me, canCin)) ?? this.remote(() => this.http.get<SignedLink>(`${this.api}/files/${fileId}/download`));
  }

  /** GET /api/report/files/{id}/downloads */
  downloads(fileId: number): Observable<DownloadEvent[]> {
    return this.fromFilesMock(m => m.mockDownloads(fileId)) ?? this.remote(() => this.http.get<DownloadEvent[]>(`${this.api}/files/${fileId}/downloads`));
  }

  /** POST /api/report/versions/{id}/signed (multipart, champ `fichier`) — PDF signé par le directeur. */
  uploadSigned(versionId: number, file: File): Observable<UploadEvent<ReportVersionDetail>> {
    if (environment.useMocks) {
      const steps = interval(120).pipe(take(10), map(i => ({ kind: 'progress' as const, value: (i + 1) * 10 })));
      const done = from(import('../mocks/report-files.mock')).pipe(map(m => ({ kind: 'done' as const, body: m.mockUploadSigned(versionId, file.name, file.size) })));
      return concat(steps, done);
    }
    const body = new FormData();
    body.append('fichier', file);
    return this.remote(() => this.http.post<ReportVersionDetail>(`${this.api}/versions/${versionId}/signed`, body, { reportProgress: true, observe: 'events' }).pipe(
      filter(e => e.type === HttpEventType.UploadProgress || e.type === HttpEventType.Response),
      map((e): UploadEvent<ReportVersionDetail> => (e.type === HttpEventType.Response
        ? { kind: 'done', body: e.body! }
        : { kind: 'progress', value: e.type === HttpEventType.UploadProgress && e.total ? Math.round((e.loaded / e.total) * 100) : 0 })),
    ));
  }

  /** DELETE /api/report/versions/{id}/signed */
  removeSigned(versionId: number): Observable<ReportVersionDetail> {
    return this.fromFilesMock(m => m.mockRemoveSigned(versionId)) ?? this.remote(() => this.http.delete<ReportVersionDetail>(`${this.api}/versions/${versionId}/signed`));
  }

  /** PATCH /api/report/versions/{id}/archive */
  archive(versionId: number): Observable<ReportVersionDetail> {
    return this.fromFilesMock(m => m.mockArchive(versionId)) ?? this.remote(() => this.http.patch<ReportVersionDetail>(`${this.api}/versions/${versionId}/archive`, {}));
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
      ouvrages: null, brevets: null, obtentions: null, habilitations: null,
    })));
  }

  private remote<T>(call: () => Observable<T>): Observable<T> {
    return environment.reportApi ? call() : throwError(() => new ReportUnavailableError());
  }

  /** Groupe d'endpoints que le serveur ne gère pas encore : indisponible tant que son drapeau n'est pas levé. */
  private remoteGroup<T>(enabled: boolean, call: () => Observable<T>): Observable<T> {
    return environment.reportApi && enabled ? call() : throwError(() => new ReportUnavailableError());
  }

  private fromChecksMock<T>(pick: (m: ChecksMock) => T, wait = 250): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/report-checks.mock')).pipe(delay(wait), map(pick));
  }

  private fromFilesMock<T>(pick: (m: FilesMock) => T, wait = 250): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/report-files.mock')).pipe(delay(wait), map(pick));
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
