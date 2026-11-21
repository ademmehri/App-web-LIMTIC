import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, defer, delay, finalize, from, map, shareReplay } from 'rxjs';

import { environment } from '../../environments/environment';
import { ContactMessage, ContactMessagePatch, ContactRequest, ContactSettings, MessageCounters } from '../models/event.model';

type MockModule = typeof import('../mocks/events.mock');

/** Formulaire de contact, paramètres généraux du laboratoire et messages reçus. */
@Injectable({ providedIn: 'root' })
export class ContactService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = environment.apiUrl;

  /** GET /api/parametres/contact — partagé par la page Contact et les autres écrans. */
  readonly settings$: Observable<ContactSettings> = defer(() =>
    this.fromMock(m => m.mockSettings()) ?? this.http.get<ContactSettings>(`${this.api}/parametres/contact`),
  ).pipe(shareReplay({ bufferSize: 1, refCount: false }));

  /** POST /api/contact — le serveur vérifie le captcha, le pot de miel et le délai de saisie. */
  send(req: ContactRequest): Observable<unknown> {
    return this.fromMock(m => m.mockSendContact(req), 900) ?? this.http.post(`${this.api}/contact`, req);
  }

  // ── Administration ─────────────────────────────────────────────────
  /** PUT /api/admin/parametres/contact */
  saveSettings(s: ContactSettings): Observable<ContactSettings> {
    return this.fromMock(m => m.mockSaveSettings(s)) ?? this.http.put<ContactSettings>(`${this.api}/admin/parametres/contact`, s);
  }

  /** GET /api/admin/messages */
  messages(): Observable<ContactMessage[]> {
    return this.fromMock(m => m.mockMessages()) ?? this.http.get<ContactMessage[]>(`${this.api}/admin/messages`);
  }

  /** PATCH /api/admin/messages/{id} — { lu?, traite?, archive?, noteInterne? } */
  updateMessage(id: number, patch: ContactMessagePatch): Observable<ContactMessage> {
    return this.fromMock(m => m.mockUpdateMessage(id, patch))
      ?? this.http.patch<ContactMessage>(`${this.api}/admin/messages/${id}`, patch);
  }

  /** DELETE /api/admin/messages/{id} — suppression définitive (données personnelles). */
  deleteMessage(id: number): Observable<void> {
    return this.fromMock(m => m.mockDeleteMessage(id)) ?? this.http.delete<void>(`${this.api}/admin/messages/${id}`);
  }

  /** GET /api/admin/messages/compteurs — pastille du menu sans charger toute la liste. */
  counters(): Observable<MessageCounters> {
    return this.fromMock(m => m.mockMessageCounters())
      ?? this.http.get<MessageCounters>(`${this.api}/admin/messages/compteurs`);
  }

  private fromMock<T>(pick: (m: MockModule) => T, ms = 250): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/events.mock')).pipe(map(pick), delay(this.isServer ? 0 : ms), finalize(done));
  }
}
