import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, PendingTasks, inject } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { Observable, defer, delay, finalize, from, map, of, shareReplay } from 'rxjs';

import { environment } from '../../environments/environment';
import { ContactMessage, ContactMessagePatch, ContactRequest, ContactSettings, ContactSubject, MessageCounters } from '../models/event.model';
import { SUBJECTS } from '../contact/contact-subjects';
import { endpointMissing, withTunisOffset } from './api/api-helpers';

/** DTO de /api/contact (partie Brahim). */
interface ContactResponseDto {
  id: number; nom: string; email: string; sujet: string; message: string; dateReception: string; lu: boolean;
}

/** Le back n'a qu'un champ « sujet » : objet et axe y sont écrits sous la forme « Collaboration · Vision et image ». */
function toSujet(req: ContactRequest): string {
  const label = SUBJECTS.find(x => x.value === req.objet)?.label ?? 'Autre';
  return (req.axe ? `${label} · ${req.axe}` : label).slice(0, 200);
}

function fromSujet(sujet: string): { objet: ContactSubject; axe: string | null } {
  const [label, ...rest] = (sujet ?? '').split(' · ');
  const objet = SUBJECTS.find(x => x.label === label)?.value ?? 'autre';
  return { objet, axe: rest.length ? rest.join(' · ') : null };
}

/** Champs non gérés par le back (traité, archivé, note interne) : faux / vides. */
function toMessage(d: ContactResponseDto): ContactMessage {
  return {
    id: d.id, nom: d.nom, email: d.email, telephone: null, ...fromSujet(d.sujet), message: d.message,
    recuLe: withTunisOffset(d.dateReception), lu: d.lu, traite: false, archive: false,
    noteInterne: null, noteAuteur: null, noteModifieeLe: null, pageOrigine: null,
  };
}

type MockModule = typeof import('../mocks/events.mock');

/** Formulaire de contact, paramètres généraux du laboratoire et messages reçus. */
@Injectable({ providedIn: 'root' })
export class ContactService {
  private readonly http = inject(HttpClient);
  private readonly pending = inject(PendingTasks);
  private readonly isServer = isPlatformServer(inject(PLATFORM_ID));
  private readonly api = environment.apiUrl;
  private readonly real = environment.contactApi;

  /** GET /api/parametres/contact — partagé par la page Contact et les autres écrans. */
  readonly settings$: Observable<ContactSettings> = defer(() =>
    this.fromMock(m => m.mockSettings()) ?? this.http.get<ContactSettings>(`${this.api}/parametres/contact`),
  ).pipe(shareReplay({ bufferSize: 1, refCount: false }));

  /** POST /api/contact — le serveur vérifie le captcha, le pot de miel et le délai de saisie. */
  /**
   * POST /api/contact/messages. Le téléphone n'a pas de champ côté back : il est ajouté à la fin du
   * message pour ne pas être perdu. Le jeton du captcha est transmis tel quel (voir docs/backend-todo.md,
   * décision captcha à prendre).
   */
  send(req: ContactRequest): Observable<unknown> {
    if (this.real) {
      if (req.siteWeb) return of(null); // pot de miel rempli : envoi ignoré, comme avant
      const message = req.telephone ? `${req.message}\n\n— Téléphone : ${req.telephone}` : req.message;
      return this.http.post(`${this.api}/contact/messages`, {
        nom: req.nom, email: req.email, sujet: toSujet(req), message, captchaToken: req.captcha,
      });
    }
    return this.fromMock(m => m.mockSendContact(req), 900) ?? this.http.post(`${this.api}/contact`, req);
  }

  // ── Administration ─────────────────────────────────────────────────
  /** PUT /api/admin/parametres/contact */
  saveSettings(s: ContactSettings): Observable<ContactSettings> {
    return this.fromMock(m => m.mockSaveSettings(s)) ?? this.http.put<ContactSettings>(`${this.api}/admin/parametres/contact`, s);
  }

  /** GET /api/admin/messages */
  messages(): Observable<ContactMessage[]> {
    if (this.real) return this.http.get<ContactResponseDto[]>(`${this.api}/contact/admin/messages`).pipe(map(l => l.map(toMessage)));
    return this.fromMock(m => m.mockMessages()) ?? this.http.get<ContactMessage[]>(`${this.api}/admin/messages`);
  }

  /** PATCH /api/admin/messages/{id} — { lu?, traite?, archive?, noteInterne? } */
  /** Seul « lu » existe côté back (PUT /api/contact/admin/messages/{id}/lu) ; traité, archivé et note : non gérés. */
  updateMessage(id: number, patch: ContactMessagePatch): Observable<ContactMessage> {
    if (this.real) {
      const unsupported = Object.keys(patch).filter(k => k !== 'lu');
      if (unsupported.length || patch.lu === false) return endpointMissing(`PATCH /api/contact/admin/messages/{id} (${unsupported.join(', ') || 'lu=false'})`);
      return this.http.put<ContactResponseDto>(`${this.api}/contact/admin/messages/${id}/lu`, {}).pipe(map(toMessage));
    }
    return this.fromMock(m => m.mockUpdateMessage(id, patch))
      ?? this.http.patch<ContactMessage>(`${this.api}/admin/messages/${id}`, patch);
  }

  /** DELETE /api/admin/messages/{id} — suppression définitive (données personnelles). */
  deleteMessage(id: number): Observable<void> {
    if (this.real) return this.http.delete<void>(`${this.api}/contact/admin/messages/${id}`);
    return this.fromMock(m => m.mockDeleteMessage(id)) ?? this.http.delete<void>(`${this.api}/admin/messages/${id}`);
  }

  /** GET /api/admin/messages/compteurs — pastille du menu sans charger toute la liste. */
  /** Compteurs calculés à partir de la liste (pas d'endpoint dédié). */
  counters(): Observable<MessageCounters> {
    if (this.real) {
      return this.messages().pipe(map(l => ({ nonLus: l.filter(m => !m.lu).length, total: l.length, traites: 0, archives: 0 })));
    }
    return this.fromMock(m => m.mockMessageCounters())
      ?? this.http.get<MessageCounters>(`${this.api}/admin/messages/compteurs`);
  }

  private fromMock<T>(pick: (m: MockModule) => T, ms = 250): Observable<T> | null {
    if (!environment.useMocks) return null;
    const done = this.pending.add();
    return from(import('../mocks/events.mock')).pipe(map(pick), delay(this.isServer ? 0 : ms), finalize(done));
  }
}
