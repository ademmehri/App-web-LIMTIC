import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { StorageHelper } from '../helpers/storage.helper';
import { PublicationDetails, PublicationDraft, blankDraft } from '../models/publication-draft.model';
import { PublicationResponse } from '../models/publication.model';

export interface StoredDraft {
  draft: PublicationDraft;
  savedAt: string;
}

/**
 * Enregistrement d'une publication saisie avec l'assistant, brouillons locaux
 * et pré-remplissage par DOI (si le back l'expose).
 */
@Injectable({ providedIn: 'root' })
export class PublicationAdminService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/publications`;

  /** Le bouton « Remplir avec le DOI » n'apparaît que si l'endpoint existe. */
  readonly doiLookupAvailable = environment.doiApi;

  /**
   * POST /api/publications ou PUT /api/publications/{id} (multipart).
   * Champs historiques + `details` (JSON) : type, support, auteurs ordonnés, axes, visibilité.
   * Les événements de progression permettent d'afficher l'envoi du PDF.
   */
  submit(draft: PublicationDraft, file: File | null, compteId: number | null): Observable<HttpEvent<PublicationResponse>> {
    const form = new FormData();
    form.append('titre', draft.titre.trim());
    form.append('resume', draft.resume.trim());
    if (draft.doi.trim()) form.append('doi', draft.doi.trim());
    form.append('anneePublication', String(draft.annee ?? ''));
    draft.motsCles.forEach(mc => form.append('motsCles', mc));
    if (compteId) form.append('compteId', String(compteId));
    if (file) form.append('fichierPdf', file);
    form.append('details', new Blob([JSON.stringify(this.detailsOf(draft))], { type: 'application/json' }));
    const url = draft.id ? `${this.api}/${draft.id}` : this.api;
    return this.http.request<PublicationResponse>(draft.id ? 'PUT' : 'POST', url, { body: form, reportProgress: true, observe: 'events' });
  }

  /** GET /api/publications/doi?valeur= — métadonnées (Crossref) pour pré-remplir l'assistant. */
  lookupDoi(doi: string): Observable<Partial<PublicationDraft>> {
    return this.http.get<Partial<PublicationDraft>>(`${this.api}/doi`, { params: { valeur: doi.trim() } });
  }

  /** Brouillon conservé dans ce navigateur (le PDF n'y est pas stocké). */
  loadDraft(key: string): StoredDraft | null {
    try {
      const raw = StorageHelper.get(key);
      if (!raw) return null;
      const stored = JSON.parse(raw) as StoredDraft;
      return { draft: { ...blankDraft(), ...stored.draft }, savedAt: stored.savedAt };
    } catch {
      return null;
    }
  }

  saveDraft(key: string, draft: PublicationDraft): string {
    const savedAt = new Date().toISOString();
    StorageHelper.set(key, JSON.stringify({ draft, savedAt }));
    return savedAt;
  }

  clearDraft(key: string): void {
    StorageHelper.remove(key);
  }

  /** Fiche existante → brouillon de l'assistant. */
  fromResponse(p: PublicationResponse): PublicationDraft {
    const d = p.details ?? {};
    const base = blankDraft();
    return {
      ...base,
      ...d,
      id: p.id,
      titre: p.titre ?? '',
      annee: p.anneePublication ?? base.annee,
      doi: p.doi ?? '',
      resume: p.resume ?? '',
      motsCles: [...(p.motsCles ?? [])],
      fichierNom: p.nomFichierPdf ?? null,
      type: d.type ?? (p.type && p.type !== 'THESE' ? p.type : null),
      axes: d.axes ?? (p.axes ?? []).map(a => a.id),
      auteurs: d.auteurs ?? [],
    };
  }

  private detailsOf(d: PublicationDraft): PublicationDetails {
    const {
      type, journal, volume, numero, pages, issn, quartile, facteurImpact, indexation, conference, lieu, pays, dateDebut, dateFin,
      rangCore, ouvrage, editeur, isbn, institution, numeroRapport, auteurs, axes, visibilite,
    } = d;
    return {
      type, journal, volume, numero, pages, issn, quartile, facteurImpact, indexation, conference, lieu, pays, dateDebut, dateFin,
      rangCore, ouvrage, editeur, isbn, institution, numeroRapport, auteurs, axes, visibilite,
    };
  }
}
