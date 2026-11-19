import { environment } from '../../environments/environment';
import { Injectable }        from '@angular/core';
import { HttpClient }        from '@angular/common/http';
import { Observable }        from 'rxjs';
import {
  HomeContent, HomeContentDto,
  News, NewsDto,
  Project, ProjectDto,
} from '../models/moderator.model';

@Injectable({ providedIn: 'root' })
export class ModeratorService {

  private readonly HOME  = `${environment.apiUrl}/moderateur/home`;
  private readonly NEWS  = `${environment.apiUrl}/moderateur/news`;
  private readonly PROJ  = `${environment.apiUrl}/moderateur/projects`;

  constructor(private http: HttpClient) {}

  // ── HOME CONTENT ─────────────────────────────────────────────────────────────
  getHomeContents(): Observable<HomeContent[]> {
    return this.http.get<HomeContent[]>(`${this.HOME}/contents`);
  }
  saveHomeContent(dto: HomeContentDto): Observable<HomeContent> {
    return this.http.post<HomeContent>(`${this.HOME}/content`, dto);
  }
  deleteHomeContent(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.HOME}/content/${id}`);
  }

  // ── NEWS ─────────────────────────────────────────────────────────────────────
  getAllNews(): Observable<News[]> {
    return this.http.get<News[]>(this.NEWS);
  }
  createNews(dto: NewsDto): Observable<News> {
    return this.http.post<News>(this.NEWS, dto);
  }
  updateNews(id: number, dto: NewsDto): Observable<News> {
    return this.http.put<News>(`${this.NEWS}/${id}`, dto);
  }
  deleteNews(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.NEWS}/${id}`);
  }

  // ── PROJECTS ─────────────────────────────────────────────────────────────────
  getAllProjects(): Observable<Project[]> {
    return this.http.get<Project[]>(this.PROJ);
  }
  getFeaturedProjects(): Observable<Project[]> {
    return this.http.get<Project[]>(`${this.PROJ}/featured`);
  }
  createProject(dto: ProjectDto): Observable<Project> {
    return this.http.post<Project>(this.PROJ, dto);
  }
  updateProject(id: number, dto: ProjectDto): Observable<Project> {
    return this.http.put<Project>(`${this.PROJ}/${id}`, dto);
  }
  deleteProject(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.PROJ}/${id}`);
  }
}