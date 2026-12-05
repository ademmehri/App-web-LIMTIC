import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PublicationResponse } from '../../models/publication.model';
import {
  AxeDetailDto, ChercheurDetailDto, ChercheurListeDto, DoctorantPublicDto, EtablissementRefDto, MasterienPublicDto,
} from './members.api';

/**
 * Appels bruts à l'API publique des membres (`/api/public/...`, partie Iheb).
 * Les listes sont mises en cache pour la durée de la page : chercheurs, doctorants, mastériens et
 * axes sont croisés par plusieurs écrans (annuaire, fiches, axes, organigramme).
 */
@Injectable({ providedIn: 'root' })
export class MembersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/public`;
  private cache = new Map<string, Observable<unknown>>();

  /** GET /api/public/{chercheurs|doctorants|axes}/{id}/publications — publications validées, les plus récentes d'abord. */
  publications(kind: 'chercheurs' | 'doctorants' | 'axes', id: number): Observable<PublicationResponse[]> {
    return this.http.get<PublicationResponse[]>(`${this.base}/${kind}/${id}/publications`);
  }

  chercheurs(): Observable<ChercheurListeDto[]> {
    return this.cached('chercheurs', () => this.http.get<ChercheurListeDto[]>(`${this.base}/chercheurs`));
  }

  /**
   * GET /api/membres/chercheurs (espace membres, connecté) : tous les chercheurs, y compris ceux dont la fiche
   * n'est pas encore validée. Sert aux listes de choix (directeur de thèse, encadrant, auteur…).
   */
  chercheursDuLabo(): Observable<ChercheurListeDto[]> {
    return this.cached('chercheurs-labo', () => this.http.get<ChercheurListeDto[]>(`${environment.apiUrl}/membres/chercheurs`));
  }

  chercheur(id: number): Observable<ChercheurDetailDto> {
    return this.http.get<ChercheurDetailDto>(`${this.base}/chercheurs/${id}`);
  }

  directeur(): Observable<ChercheurDetailDto> {
    return this.http.get<ChercheurDetailDto>(`${this.base}/directeur`);
  }

  doctorants(params: { directeurId?: number } = {}): Observable<DoctorantPublicDto[]> {
    const key = `doctorants:${params.directeurId ?? ''}`;
    return this.cached(key, () => this.http.get<DoctorantPublicDto[]>(`${this.base}/doctorants`, { params: { ...params } }));
  }

  masteriens(params: { encadrantId?: number } = {}): Observable<MasterienPublicDto[]> {
    const key = `masteriens:${params.encadrantId ?? ''}`;
    return this.cached(key, () => this.http.get<MasterienPublicDto[]>(`${this.base}/masteriens`, { params: { ...params } }));
  }

  axes(): Observable<AxeDetailDto[]> {
    return this.cached('axes', () => this.http.get<AxeDetailDto[]>(`${this.base}/axes`));
  }

  axe(id: number): Observable<AxeDetailDto> {
    return this.http.get<AxeDetailDto>(`${this.base}/axes/${id}`);
  }

  /** Établissement (texte saisi) → identifiant, d'après GET /api/admin/etablissements (null si inconnu). */
  etablissementId(nom: string | null | undefined): Observable<number | null> {
    const key = nom?.trim().toLowerCase();
    if (!key) return of(null);
    return this.cached('etablissements', () => this.http.get<EtablissementRefDto[]>(`${environment.apiUrl}/admin/etablissements`)).pipe(
      map(list => list.find(e => e.nom.trim().toLowerCase() === key)?.id ?? null),
      catchError(() => of(null)),
    );
  }

  /** À appeler après une modification en administration. */
  invalidate(): void {
    this.cache.clear();
  }

  private cached<T>(key: string, load: () => Observable<T>): Observable<T> {
    let hit = this.cache.get(key) as Observable<T> | undefined;
    if (!hit) {
      hit = load().pipe(shareReplay({ bufferSize: 1, refCount: false }));
      this.cache.set(key, hit);
      // une erreur ne reste pas en cache : le bouton « Réessayer » relance l'appel
      hit.subscribe({ error: () => this.cache.delete(key) });
    }
    return hit;
  }
}
