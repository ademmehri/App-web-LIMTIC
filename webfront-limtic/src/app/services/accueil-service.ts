import { environment } from '../../environments/environment';
// accueil.service.ts
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Domaine } from '../models/domain.model';



@Injectable({
  providedIn: 'root'
})
export class AccueilService {

  private baseUrl = `${environment.apiUrl}`;

  constructor(private http: HttpClient) {}

  getDomaines(): Observable<Domaine[]> {
    return this.http.get<Domaine[]>(`${this.baseUrl}/domaines`);
  }

}