import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { Icon } from '../../shared/icon/icon';
import { LegalBundle, LegalCode } from '../../models/legal.model';
import { LegalService } from '../../services/legal.service';
import { SiteSettingsService } from '../../services/site-settings.service';
import { DirectorService } from '../../services/director.service';
import { LOADING, Loadable, toLoadable } from '../../researchers/loadable';
import { readingMinutes, tocOf } from '../../news/news-rich-text';
import { LEGAL_TITLES } from '../legal-drafts';
import { DATA_INVENTORY } from '../data-inventory';
import { LegalValues, fillText, renderLegal } from '../legal-render';
import { LegalTableRow } from '../data-table-legal/data-table-legal';
import { LegalSummary } from '../legal-summary/legal-summary';
import { LegalToc } from '../legal-toc/legal-toc';
import { LegalArticle } from '../legal-article/legal-article';

const SHORT = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Africa/Tunis' });
const LONG = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Tunis' });
const MISSING = 'à préciser';

/**
 * Page légale (/confidentialite, /mentions-legales) : en-tête, « En bref », sommaire collé, texte en
 * sections numérotées, contact et historique des versions. Tant que la page n'est pas validée dans
 * l'administration, seul un texte d'attente neutre est affiché.
 */
@Component({
  selector: 'app-legal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter, Icon, LegalSummary, LegalToc, LegalArticle],
  templateUrl: './legal-page.html',
  styleUrls: ['./legal-page.css', './legal-page-extras.css', './legal-page-print.css'],
})
export class LegalPage {
  private readonly route = inject(ActivatedRoute);
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly site = inject(SiteSettingsService);

  protected readonly code = (this.route.snapshot.data['legal'] ?? 'confidentialite') as LegalCode;
  protected readonly title = LEGAL_TITLES[this.code];
  protected readonly isPrivacy = this.code === 'confidentialite';

  protected readonly state = toSignal(inject(LegalService).get(this.code).pipe(toLoadable()), {
    initialValue: LOADING as Loadable<LegalBundle>,
  });
  private readonly director = toSignal(
    inject(DirectorService).get().pipe(map(d => `${d.chercheur.prenom} ${d.chercheur.nom}`), catchError(() => of(null))),
    { initialValue: null },
  );

  protected readonly bundle = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? s.data : null;
  });
  protected readonly published = computed(() => {
    const p = this.bundle()?.page;
    return !!p && p.statut === 'PUBLIEE' && !!p.contenu.trim();
  });

  private readonly values = computed<LegalValues>(() => {
    const id = this.site.identity();
    const c = this.bundle()?.complements;
    return {
      laboratoire: [`${id.nom} (${id.acronyme})`, id.etablissement, id.universite].filter(Boolean).join(', '),
      email: this.site.contact().email,
      adresse: this.site.address() || null,
      directeur: this.director(),
      hebergeur: c?.hebergeur ?? null,
      'declaration-inpdp': c?.declarationInpdp ?? 'à confirmer',
    };
  });

  protected readonly rendered = computed(() => renderLegal(this.bundle()?.page.contenu ?? '', this.values(), MISSING));
  protected readonly highlights = computed(() =>
    (this.bundle()?.page.enBref ?? []).map(h => ({ ...h, texte: fillText(h.texte, this.values(), MISSING) })));
  protected readonly toc = computed(() => {
    const r = this.rendered();
    return tocOf(r.before + (r.after ?? '')).filter(e => e.level === 2);
  });
  protected readonly rows = computed<LegalTableRow[]>(() => {
    const c = this.bundle()?.complements;
    const months = this.site.settings().conservationMessagesMois;
    return DATA_INVENTORY.map(r => {
      const value = r.duree.kind === 'messages' ? (months ? `${months} mois, puis suppression.` : null)
        : r.duree.kind === 'complement' ? c?.durees[r.duree.key] ?? null : r.duree.text;
      return { ...r, duree: value ?? MISSING, dureeManquante: !value };
    });
  });
  protected readonly minutes = computed(() => {
    const r = this.rendered();
    return readingMinutes(r.before + (r.after ?? '')) + (r.after !== null ? 1 : 0);
  });
  protected readonly updated = computed(() => {
    const d = this.bundle()?.page.dateMiseAJour;
    return d ? SHORT.format(new Date(d)) : null;
  });
  protected readonly versions = computed(() =>
    (this.bundle()?.page.versions ?? []).map(v => ({ ...v, label: LONG.format(new Date(v.date)) })));
  protected readonly contactLink = this.isPrivacy ? { sujet: 'donnees-personnelles' } : null;
  protected readonly copied = signal(false);
  private copyTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    if (this.route.snapshot.fragment === 'credits') inject(Router).navigate(['/credits'], { replaceUrl: true });
    inject(Title).setTitle(`${this.title} — LIMTIC`);
    inject(Meta).updateTag({
      name: 'description',
      content: this.isPrivacy
        ? 'Données collectées par le site du LIMTIC, finalités, durées de conservation, services tiers et droits des personnes.'
        : 'Éditeur, directeur de la publication, hébergement et propriété intellectuelle du site du LIMTIC.',
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.copyTimer));
  }

  /** L'historique est déplié pour figurer dans le document imprimé. */
  protected print(): void {
    if (!this.isBrowser) return;
    this.doc.querySelectorAll<HTMLDetailsElement>('.history').forEach(d => (d.open = true));
    this.doc.defaultView?.print();
  }

  protected copyLink(): void {
    if (!this.isBrowser) return;
    const url = `${this.doc.location.origin}${this.doc.location.pathname}`;
    navigator.clipboard?.writeText(url).then(() => {
      this.copied.set(true);
      clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.copied.set(false), 2500);
    }, () => undefined);
  }
}
