import { HttpClient } from '@angular/common/http';
import { DOCUMENT, Injectable, computed, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationStart, Router } from '@angular/router';
import { Observable, catchError, delay, filter, firstValueFrom, from, map, of, tap, timeout } from 'rxjs';

import { environment } from '../../environments/environment';
import { DEFAULT_FAVICON, DEFAULT_LOGO, DEFAULT_SETTINGS, NETWORKS } from '../data/site-settings.defaults';
import { ContactSettings } from '../models/event.model';
import {
  NetworkKey, SettingsFile, SiteContact, SiteIdentity, SiteNetwork, SiteSeo, SiteSettings,
} from '../models/site-settings.model';
import { ContactService } from './contact.service';

type MockModule = typeof import('../mocks/settings.mock');

/** Réponse de GET /api/parametres : tous les groupes sont facultatifs (valeurs par défaut sinon). */
type SettingsResponse = Partial<Omit<SiteSettings, 'contact' | 'reseaux'>> & { contact?: ContactSettings | null };

const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Adresse complète sur une ligne : « 2 rue …, 2080 Ariana, Tunisie ». */
export function fullAddress(c: SiteContact): string | null {
  const city = [c.codePostal, c.ville].filter(Boolean).join(' ');
  return [c.adresse, city, c.pays].filter(Boolean).join(', ') || null;
}

/**
 * Paramètres du site (identité, logos, coordonnées, réseaux, référencement), chargés une fois au
 * démarrage (`provideAppInitializer`) et partagés par la navbar, le pied de page, la page Contact
 * et les balises meta. Sans réponse du serveur, les valeurs par défaut s'appliquent.
 * Aucun accès à `window` : le même code sert au rendu serveur.
 */
@Injectable({ providedIn: 'root' })
export class SiteSettingsService {
  private readonly http = inject(HttpClient);
  private readonly contactApi = inject(ContactService);
  private readonly doc = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly api = environment.apiUrl;

  private readonly state = signal<SiteSettings>(DEFAULT_SETTINGS);
  readonly settings = this.state.asReadonly();
  readonly loaded = signal(false);

  readonly identity = computed(() => this.state().identite);
  readonly logo = computed(() => this.state().logos.clair ?? DEFAULT_LOGO);
  readonly logoDark = computed(() => this.state().logos.sombre);
  readonly contact = computed(() => this.state().contact);
  readonly address = computed(() => fullAddress(this.state().contact));
  /** Réseaux renseignés et visibles, dans l'ordre d'affichage. */
  readonly networks = computed(() => {
    const r = this.state().reseaux;
    return NETWORKS.filter(n => r[n.key].url && r[n.key].visible).map(n => ({ ...n, url: r[n.key].url! }));
  });
  /** « Laboratoire de recherche … — ISI, Université de Tunis El Manar » quand la présentation est vide. */
  readonly description = computed(() => {
    const i = this.identity();
    return i.presentation || `${i.nom} — ${[i.etablissement, i.universite].filter(Boolean).join(', ')}.`;
  });

  constructor() {
    inject(Router).events.pipe(filter(e => e instanceof NavigationStart)).subscribe(() => this.applyDefaults());
  }

  /** Appelé au démarrage : ne bloque jamais plus de 4 s, ni en cas d'erreur. */
  load(): Promise<void> {
    return firstValueFrom(this.fetch().pipe(
      timeout(4000),
      catchError(() => of(null)),
      tap(res => {
        if (res) this.state.set(merge(res));
        this.loaded.set(true);
        this.applyFavicon();
        this.applyDefaults();
      }),
      map(() => undefined),
    ));
  }

  /** GET /api/parametres, à défaut GET /api/parametres/contact (seul endpoint disponible aujourd'hui). */
  private fetch(): Observable<SettingsResponse | null> {
    return this.fromMock(m => m.mockSiteSettings() as SettingsResponse)
      ?? this.http.get<SettingsResponse>(`${this.api}/parametres`).pipe(
        catchError(() => this.contactApi.settings$.pipe(map(contact => ({ contact })))),
      );
  }

  // ── Administration ───────────────────────────────────────────────

  /** PUT /api/admin/parametres/{identite|seo} */
  saveGroup(group: 'identite', value: SiteIdentity): Observable<void>;
  saveGroup(group: 'seo', value: SiteSeo): Observable<void>;
  saveGroup(group: 'identite' | 'seo', value: SiteIdentity | SiteSeo): Observable<void> {
    const req = this.fromMock(m => m.mockSaveGroup(group, value))
      ?? this.http.put<void>(`${this.api}/admin/parametres/${group}`, value);
    return req.pipe(tap(() => this.patch({ [group === 'identite' ? 'identite' : 'seo']: value } as Partial<SiteSettings>)));
  }

  /**
   * Coordonnées et réseaux : PUT /api/admin/parametres/contact, l'endpoint existant,
   * avec les champs nouveaux en plus (ignorés tant que le back ne les gère pas).
   */
  saveContact(contact: SiteContact, reseaux: Record<NetworkKey, SiteNetwork>): Observable<void> {
    const body: ContactSettings = {
      ...contact,
      reseaux: Object.fromEntries(NETWORKS.map(n => [n.key, reseaux[n.key].url])),
      reseauxMasques: NETWORKS.filter(n => reseaux[n.key].url && !reseaux[n.key].visible).map(n => n.key),
    };
    return this.contactApi.saveSettings(body).pipe(
      tap(() => this.patch({ contact: { ...contact }, reseaux: structuredClone(reseaux) })),
      map(() => undefined),
    );
  }

  /** POST /api/admin/parametres/fichiers/{type} (multipart `fichier`) → `{ url }`. */
  upload(type: SettingsFile, file: File): Observable<string> {
    const form = new FormData();
    form.append('fichier', file);
    return (this.fromMock(m => m.mockUpload(type, file))
      ?? this.http.post<{ url: string }>(`${this.api}/admin/parametres/fichiers/${type}`, form)).pipe(
      map(r => r.url),
      tap(url => this.setFile(type, url)),
    );
  }

  /** DELETE /api/admin/parametres/fichiers/{type} */
  removeFile(type: SettingsFile): Observable<void> {
    return (this.fromMock(m => m.mockRemoveFile(type))
      ?? this.http.delete<void>(`${this.api}/admin/parametres/fichiers/${type}`)).pipe(tap(() => this.setFile(type, null)));
  }

  private setFile(type: SettingsFile, url: string | null): void {
    const s = this.state();
    if (type === 'partage') this.patch({ seo: { ...s.seo, image: url } });
    else this.patch({ logos: { ...s.logos, [type === 'logo-clair' ? 'clair' : type === 'logo-sombre' ? 'sombre' : 'favicon']: url } });
    if (type === 'favicon') this.applyFavicon();
  }

  private patch(change: Partial<SiteSettings>): void {
    this.state.update(s => ({ ...s, ...change }));
  }

  // ── Balises du document ──────────────────────────────────────────

  private applyFavicon(): void {
    const href = this.state().logos.favicon ?? DEFAULT_FAVICON;
    let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.rel = 'icon';
      this.doc.head.appendChild(link);
    }
    link.href = href;
  }

  /**
   * Titre, description et balises Open Graph par défaut, posés à chaque navigation :
   * une page qui définit les siens (dans son constructeur) les remplace ensuite.
   */
  private applyDefaults(): void {
    const { seo, identite } = this.state();
    const description = seo.description || this.description();
    this.title.setTitle(seo.titre || identite.acronyme);
    const tags: [string, string, 'name' | 'property'][] = [
      ['description', description, 'name'],
      ['keywords', seo.motsCles.join(', '), 'name'],
      ['og:site_name', identite.acronyme, 'property'],
      ['og:type', 'website', 'property'],
      ['og:title', seo.titre || identite.acronyme, 'property'],
      ['og:description', description, 'property'],
      ['twitter:card', seo.image ? 'summary_large_image' : 'summary', 'name'],
    ];
    for (const [key, content, attr] of tags) {
      if (content) this.meta.updateTag({ [attr]: key, content });
      else this.meta.removeTag(`${attr}="${key}"`);
    }
    if (seo.image) this.meta.updateTag({ property: 'og:image', content: seo.image });
    else this.meta.removeTag('property="og:image"');
  }

  private fromMock<T>(pick: (m: MockModule) => T): Observable<T> | null {
    if (!environment.useMocks) return null;
    return from(import('../mocks/settings.mock')).pipe(map(pick), delay(0));
  }
}

/** Fusionne la réponse avec les valeurs par défaut : un champ vide garde la valeur sûre. */
function merge(res: SettingsResponse): SiteSettings {
  const d = DEFAULT_SETTINGS;
  const c = res.contact ?? null;
  const masked = new Set(c?.reseauxMasques ?? []);
  const reseaux = Object.fromEntries(NETWORKS.map(n => {
    const url = blank(c?.reseaux?.[n.key as keyof ContactSettings['reseaux']]);
    return [n.key, { url, visible: !masked.has(n.key) }];
  })) as Record<NetworkKey, SiteNetwork>;
  const i = res.identite;
  return {
    identite: {
      nom: blank(i?.nom) ?? d.identite.nom,
      acronyme: blank(i?.acronyme) ?? d.identite.acronyme,
      etablissement: blank(i?.etablissement) ?? d.identite.etablissement,
      universite: blank(i?.universite) ?? d.identite.universite,
      presentation: i?.presentation ?? '',
      code: blank(i?.code),
    },
    logos: { ...d.logos, ...res.logos },
    contact: c ? {
      email: blank(c.email), telephone: blank(c.telephone), fax: blank(c.fax), adresse: blank(c.adresse),
      codePostal: blank(c.codePostal), ville: blank(c.ville), pays: blank(c.pays), horaires: blank(c.horaires),
      coordonnees: c.coordonnees ?? null,
    } : d.contact,
    reseaux,
    seo: { ...d.seo, ...res.seo, titre: blank(res.seo?.titre) ?? d.seo.titre, description: blank(res.seo?.description) ?? d.seo.description },
    conservationMessagesMois: res.conservationMessagesMois ?? d.conservationMessagesMois,
  };
}

