import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class AdminService {
  private baseUrl = `${environment.apiUrl}`;
  private apiUrl = `${this.baseUrl}/admin`;

  constructor(private http: HttpClient) {}

  // ════════════════════════════════════════════════════ CHERCHEURS
  getChercheurs(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/chercheurs`);
  }

  getChercheur(id: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/chercheurs/${id}`);
  }

  createChercheur(request: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/chercheurs`, request);
  }

  updateChercheur(id: number, request: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/chercheurs/${id}`, request);
  }

  deleteChercheur(id: number): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/chercheurs/${id}`);
  }

  searchChercheurs(term: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/chercheurs/search`, {
      params: { q: term }
    });
  }

  // ════════════════════════════════════════════════════ PUBLICATIONS
  getPublications(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/publications`);
  }

  getPublication(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/publications/${id}`);
  }

  createPublication(request: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/publications`, request);
  }

  updatePublication(id: number, request: any): Observable<any> {
    return this.http.put<any>(`${this.baseUrl}/publications/${id}`, request);
  }

  deletePublication(id: number): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/publications/${id}`);
  }

  changeStatutPublication(id: number, statut: 'PUBLIEE' | 'REJETEE' | 'EN_ATTENTE'): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/publications/${id}/statut`, { statut });
  }

  // ════════════════════════════════════════════════════ DOMAINES
  getDomaines(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/domaines`);
  }

  
  getDomaineByName(name: string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/domaines/search`, {
      params: { q: name }
    });
  }

  getDomaine(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/domaines/${id}`);
  }

  createDomaine(request: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/domaines`, request);
  }

  updateDomaine(id: number, request: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/domaines/${id}`, request);
  }

  deleteDomaine(id: number): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/domaines/${id}`);
  }

  // ════════════════════════════════════════════════════ COMPTES
  getComptes(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/comptes`);
  }

  getCompte(id: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/comptes/${id}`);
  }

  createCompte(request: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/comptes`, request);
  }

  updateCompte(id: number, request: any): Observable<any> {
    console.log('Updating compte with ID:', id, 'and request:', request);
    return this.http.put<any>(`${this.apiUrl}/comptes/${id}`, request);
  }

  deleteCompte(id: number): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/comptes/${id}`);
  }
}