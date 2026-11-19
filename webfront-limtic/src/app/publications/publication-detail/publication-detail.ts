import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, map, of, switchMap, tap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { FooterComponent } from '../../footer/footer';
import { Icon } from '../../shared/icon/icon';
import { ResearcherAvatar } from '../../researchers/researcher-avatar/researcher-avatar';
import { LOADING, Loadable, toLoadable } from '../../researchers/loadable';
import { PublicationResponse } from '../../models/publication.model';
import { PublicationService } from '../../services/publication-service';
import { ResearcherService } from '../../services/researcher.service';
import { AuthorIndex, splitName } from '../author-match';
import { CiteDialog } from '../cite-dialog/cite-dialog';
import { referenceOf } from '../publication-result-card/publication-result-card';
import { TYPE_OPTIONS } from '../search-state';

/** Fiche d'une publication : /publications/:id */
@Component({
  selector: 'app-publication-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, FooterComponent, Icon, ResearcherAvatar, CiteDialog],
  templateUrl: './publication-detail.html',
  styleUrl: './publication-detail.css',
})
export class PublicationDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly pubs = inject(PublicationService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  private readonly reload = signal(0);
  protected readonly citing = signal<PublicationResponse | null>(null);

  protected readonly state = toSignal(
    combineLatest([this.route.paramMap.pipe(map(p => Number(p.get('id')))), toObservable(this.reload)]).pipe(
      switchMap(([id]) => this.pubs.consulter(id).pipe(tap(p => this.setSeo(p)), toLoadable())),
    ),
    { initialValue: LOADING as Loadable<PublicationResponse> },
  );
  protected readonly pub = computed(() => {
    const s = this.state();
    return s.status === 'ok' ? s.data : null;
  });
  protected readonly notFound = computed(() => {
    const s = this.state();
    return s.status === 'error' && s.notFound;
  });

  private readonly authors = toSignal(inject(ResearcherService).list().pipe(
    map(l => new AuthorIndex(l)), catchError(() => of(null))), { initialValue: null as AuthorIndex | null });
  protected readonly author = computed(() => {
    const name = this.pub()?.auteurNomComplet?.trim() ?? '';
    const researcher = this.authors()?.find(name) ?? null;
    return { name, researcher, ...(researcher ?? splitName(name)) };
  });
  protected readonly typeLabel = computed(() =>
    TYPE_OPTIONS.find(t => !!t.value && t.value === this.pub()?.type)?.label ?? null);
  protected readonly reference = computed(() => (this.pub() ? referenceOf(this.pub()!) : ''));
  protected readonly pdfUrl = computed(() => {
    const p = this.pub();
    return p?.aunFichierPdf ? this.pubs.getPdfUrl(p.id) : null;
  });

  protected retry(): void {
    this.reload.update(n => n + 1);
  }

  private setSeo(p: PublicationResponse): void {
    this.title.setTitle(`${p.titre} — Publications du LIMTIC`);
    const resume = (p.resume ?? '').replace(/\s+/g, ' ').trim();
    this.meta.updateTag({
      name: 'description',
      content: resume ? resume.slice(0, 155).replace(/\s+\S*$/, '') + '…' : `${p.titre}, ${p.anneePublication}.`,
    });
  }
}
