import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ProjectDto } from '../projects/projects';

@Injectable({ providedIn: 'root' })
export class ProjectService {

  private readonly BASE = `${environment.apiUrl}/moderateur/projects`;   // ← adaptez selon votre backend

  constructor(private http: HttpClient) {}

  /** GET /api/projects — récupère tous les projets publics */
  getAll(): Observable<ProjectDto[]> {
    return this.http.get<ProjectDto[]>(this.BASE);
  }

  /** GET /api/projects/{id} */
  getById(id: number): Observable<ProjectDto> {
    return this.http.get<ProjectDto>(`${this.BASE}/${id}`);
  }
}