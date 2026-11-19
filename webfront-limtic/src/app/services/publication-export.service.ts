import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, map } from 'rxjs';

import { environment } from '../../environments/environment';
import { PublicationResponse } from '../models/publication.model';
import { ResearcherPublication } from '../models/researcher.model';
import { BrowserActions } from '../researchers/browser-actions';
import { SearchState, toSearchParams } from '../publications/search-state';
import {
  EXPORT_MIME, ExportFormat, exportFilename, exportResearcherPublications, exportSearchResults,
} from '../publications/publication-export';

/**
 * Export des listes de publications (BibTeX, CSV).
 * Avec `environment.exportApi` : GET /api/publications/export?format=&<filtres> ;
 * sinon le fichier est produit dans le navigateur à partir de la liste filtrée complète.
 */
@Injectable({ providedIn: 'root' })
export class PublicationExportService {
  private readonly http = inject(HttpClient);
  private readonly actions = inject(BrowserActions);

  exportSearch(state: SearchState, list: PublicationResponse[], format: ExportFormat): Observable<void> {
    const filename = exportFilename(format);
    if (environment.exportApi) {
      const { page: _page, tout: _tout, ...filters } = toSearchParams(state);
      const params = Object.fromEntries(Object.entries({ ...filters, format }).filter(([, v]) => v != null)) as Record<string, string>;
      return this.http.get(`${environment.apiUrl}/publications/export`, { params, responseType: 'blob' })
        .pipe(map(blob => this.actions.downloadBlob(filename, blob)));
    }
    return this.local(filename, format, () => exportSearchResults(list, format));
  }

  exportResearcher(list: ResearcherPublication[], format: ExportFormat): Observable<void> {
    return this.local(exportFilename(format), format, () => exportResearcherPublications(list, format));
  }

  /** Génération locale, différée d'un tour pour laisser s'afficher l'indicateur de chargement. */
  private local(filename: string, format: ExportFormat, build: () => string): Observable<void> {
    return defer(() => new Promise<void>(resolve => setTimeout(() => {
      this.actions.download(filename, build(), EXPORT_MIME[format]);
      resolve();
    })));
  }
}
