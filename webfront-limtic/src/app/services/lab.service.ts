import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, catchError, delay, finalize, from, map, of, shareReplay } from 'rxjs';

import { environment } from '../../environments/environment';
import { EMPTY_PRESENTATION, LabPresentation } from '../models/lab.model';
import { isPending, pendingFile } from '../shared/pending-uploads';

type MockModule = typeof import('../mocks/lab.mock');

/** Complète une réponse partielle : toute section absente est vide (donc masquée). */
function complete(p: Partial<LabPresentation> | null): LabPresentation {
  const e = EMPTY_PRESENTATION;
  return {
    ...e,
    ...p,
    sections: { ...e.sections, ...(p?.sections ?? {}) },
    dates: [...(p?.dates ?? [])].sort((a, b) => a.annee - b.annee),
    fonctionnement: p?.fonctionnement ?? [],
    temoignages: (p?.temoignages ?? []).filter(t => t.accord),
  };
}

/** Présentation du laboratoire (page /laboratoire, bloc « À propos » de l'accueil, onglet des paramètres). */
@Injectable({ providedIn: 'root' })
export class LabService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = `${environment.apiUrl}/laboratoire/presentation`;
  private readonly adminApi = `${environment.apiUrl}/admin/laboratoire/presentation`;
  private cache$: Observable<LabPresentation> | null = null;

  /** GET /api/laboratoire/presentation ; sans réponse, une présentation vide (rien n'est affiché). */
  presentation(): Observable<LabPresentation> {
    this.cache$ ??= (this.fromMock<Partial<LabPresentation> | null>(m => m.mockPresentation())
      ?? this.http.get<Partial<LabPresentation> | null>(this.api).pipe(catchError(() => of(null)))).pipe(
      map(p => complete(p)),
      shareReplay(1),
    );
    return this.cache$;
  }

  /** Version de l'administration : témoignages sans accord compris. */
  adminPresentation(): Observable<LabPresentation> {
    return (this.fromMock(m => m.mockAdminPresentation()) ?? this.http.get<LabPresentation>(this.adminApi)).pipe(
      map(p => ({ ...complete(p), temoignages: p.temoignages ?? [] })),
    );
  }

  /**
   * PUT /api/admin/laboratoire/presentation (multipart) : `donnees` (JSON, adresses des nouveaux fichiers à null),
   * `photo_{section}_{n}`, `couverture`, `video`, `photoFonctionnement`, `temoignage_{n}`.
   */
  save(p: LabPresentation, videoFile: File | null): Observable<LabPresentation> {
    const mock = this.fromMock(m => m.mockSavePresentation(p));
    const req = mock ?? this.http.put<LabPresentation>(this.adminApi, this.form(p, videoFile));
    return req.pipe(map(saved => {
      this.cache$ = null;
      return saved;
    }));
  }

  private form(p: LabPresentation, videoFile: File | null): FormData {
    const form = new FormData();
    const clean = (url: string | null | undefined) => (isPending(url) ? null : url ?? null);
    const add = (key: string, url: string | null | undefined) => {
      const f = pendingFile(url);
      if (f) form.append(key, f);
    };
    const sections = Object.fromEntries(Object.entries(p.sections).map(([k, s]) => {
      s.photos.forEach((ph, i) => add(`photo_${k}_${i}`, ph.url));
      return [k, { ...s, photos: s.photos.map(ph => ({ ...ph, url: clean(ph.url) })) }];
    }));
    add('couverture', p.video?.couverture);
    add('photoFonctionnement', p.photoFonctionnement?.url);
    p.temoignages.forEach((t, i) => add(`temoignage_${i}`, t.photoUrl));
    if (videoFile) form.append('video', videoFile);
    const data = {
      ...p,
      sections,
      video: p.video ? { ...p.video, url: videoFile ? null : p.video.url, couverture: clean(p.video.couverture) } : null,
      photoFonctionnement: p.photoFonctionnement ? { ...p.photoFonctionnement, url: clean(p.photoFonctionnement.url) } : null,
      temoignages: p.temoignages.map(t => ({ ...t, photoUrl: clean(t.photoUrl) })),
    };
    form.append('donnees', new Blob([JSON.stringify(data)], { type: 'application/json' }));
    return form;
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/lab.mock')).pipe(map(pick), delay(this.isServer ? 0 : 200), finalize(done));
  }
}
