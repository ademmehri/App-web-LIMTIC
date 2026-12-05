import { environment } from '../../environments/environment';
import { Injectable }        from '@angular/core';
import { HttpClient }        from '@angular/common/http';
import { Observable }        from 'rxjs';
import {
  HomeContent, HomeContentDto,
  News, NewsDto,
} from '../models/moderator.model';

@Injectable({ providedIn: 'root' })
export class ModeratorService {

  private readonly HOME  = `${environment.apiUrl}/moderateur/home`;
  private readonly NEWS  = `${environment.apiUrl}/moderateur/news`;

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
  /** POST /api/moderateur/news/{id}/image (multipart « image ») : image de couverture. */
  uploadNewsImage(id: number, image: File): Observable<News> {
    const form = new FormData();
    form.append('image', image);
    return this.http.post<News>(`${this.NEWS}/${id}/image`, form);
  }
  /** PUT /api/moderateur/news/{id}/valider (administration) */
  validateNews(id: number): Observable<News> {
    return this.http.put<News>(`${this.NEWS}/${id}/valider`, {});
  }
  /** PUT /api/moderateur/news/{id}/rejeter { motif } (motif obligatoire) */
  rejectNews(id: number, motif: string): Observable<News> {
    return this.http.put<News>(`${this.NEWS}/${id}/rejeter`, { motif });
  }
  deleteNews(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.NEWS}/${id}`);
  }

}