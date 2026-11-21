import {
  ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, PLATFORM_ID, afterNextRender, computed, inject,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';

import { Navbar } from '../../navbar/navbar';
import { SiteFooter } from '../../site-footer/site-footer';
import { Icon } from '../../shared/icon/icon';
import { AxisImage } from '../../axes/axis-image/axis-image';
import { NewsService } from '../../services/news.service';
import { NewsItem, NewsSummary } from '../../models/news.model';
import { LOADING, Loadable, dataOr, toLoadable } from '../../researchers/loadable';
import { gradeLabel } from '../../researchers/researcher-labels';
import { NewsCard } from '../news-card/news-card';
import { TableOfContents } from '../table-of-contents/table-of-contents';
import { ShareCard } from '../share-card/share-card';
import { NewsProse } from '../news-prose/news-prose';
import { readingMinutes, tocOf } from '../news-rich-text';
import { LINK_LABEL, LINK_ROUTE, authorLabel, authorName, displayDate, longDate } from '../news-utils';

/** Page d'une actualité (/actualites/:slug). */
@Component({
  selector: 'app-news-article-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Navbar, SiteFooter, Icon, AxisImage, NewsCard, TableOfContents, ShareCard, NewsProse],
  templateUrl: './news-article-page.html',
  styleUrls: ['./news-article-page.css', './news-article-extras.css'],
})
export class NewsArticlePage {
  private readonly service = inject(NewsService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly doc = inject(DOCUMENT);

  private readonly slug = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map(p => p.get('slug') ?? ''), distinctUntilChanged()),
    { initialValue: '' },
  );
  protected readonly state = toSignal(
    toObservable(this.slug).pipe(switchMap(s => this.service.get(s).pipe(tap(n => this.setSeo(n)), toLoadable()))),
    { initialValue: LOADING as Loadable<NewsItem> },
  );
  protected readonly related = toSignal(
    toObservable(this.slug).pipe(switchMap(s => this.service.related(s).pipe(catchError(() => of([] as NewsSummary[]))))),
    { initialValue: [] as NewsSummary[] },
  );

  protected readonly news = computed(() => dataOr(this.state(), null as NewsItem | null));
  protected readonly notFound = computed(() => {
    const s = this.state();
    return s.status === 'error' && s.notFound;
  });
  protected readonly toc = computed(() => tocOf(this.news()?.contenu ?? ''));
  protected readonly minutes = computed(() => readingMinutes(this.news()?.contenu));
  protected readonly published = computed(() => {
    const n = this.news();
    return n ? longDate(displayDate(n)) : '';
  });
  protected readonly updated = computed(() => {
    const n = this.news();
    return n?.updatedAt && longDate(n.updatedAt) !== this.published() ? longDate(n.updatedAt) : '';
  });
  protected readonly byline = computed(() => authorLabel(this.news()?.auteur));
  protected readonly authorFull = computed(() => authorName(this.news()?.auteur));
  protected readonly grade = computed(() => {
    const g = this.news()?.auteur?.grade;
    return g ? gradeLabel(g) : null;
  });
  protected readonly initials = computed(() => {
    const a = this.news()?.auteur;
    return a ? `${a.prenom[0] ?? ''}${a.nom[0] ?? ''}`.toUpperCase() : '';
  });
  protected readonly crumb = computed(() => {
    const t = this.news()?.titre ?? '';
    return t.length > 48 ? `${t.slice(0, 46).replace(/\s+\S*$/, '')}…` : t;
  });
  protected readonly link = computed(() => {
    const l = this.news()?.elementLie;
    return l ? { label: LINK_LABEL[l.type], titre: l.titre, route: [LINK_ROUTE[l.type], l.ref] } : null;
  });
  protected readonly shareUrl = computed(() => `${this.doc.location?.origin ?? ''}/actualites/${this.news()?.slug ?? ''}`);

  constructor() {
    // Barre de lecture : calculée dans le navigateur uniquement
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      let frame = 0;
      const measure = () => {
        frame = 0;
        const article = this.doc.querySelector<HTMLElement>('.news-prose');
        const bar = this.doc.querySelector<HTMLElement>('.progress__bar');
        if (!article || !bar) return;
        const r = article.getBoundingClientRect();
        const total = r.height - innerHeight * 0.6;
        const ratio = total > 0 ? Math.min(1, Math.max(0, (innerHeight * 0.4 - r.top) / total)) : 0;
        bar.style.transform = `scaleX(${ratio})`;
      };
      const onScroll = () => { if (!frame) frame = requestAnimationFrame(measure); };
      addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', onScroll, { passive: true });
      destroyRef.onDestroy(() => {
        removeEventListener('scroll', onScroll);
        removeEventListener('resize', onScroll);
        cancelAnimationFrame(frame);
      });
    });
  }

  private setSeo(n: NewsItem): void {
    const title = `${n.titre} — Actualités du LIMTIC`;
    const description = n.chapeau.length > 158 ? `${n.chapeau.slice(0, 155).replace(/\s+\S*$/, '')}…` : n.chapeau;
    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:type', content: 'article' });
    this.meta.updateTag({ property: 'og:title', content: n.titre });
    this.meta.updateTag({ property: 'og:description', content: description });
    const origin = this.doc.location?.origin ?? '';
    this.meta.updateTag({ property: 'og:url', content: `${origin}/actualites/${n.slug}` });
    if (n.image) {
      const url = /^https?:/.test(n.image.url) ? n.image.url : `${origin}/${n.image.url.replace(/^\//, '')}`;
      this.meta.updateTag({ property: 'og:image', content: url });
      this.meta.updateTag({ property: 'og:image:alt', content: n.image.alt });
    } else {
      this.meta.removeTag('property="og:image"');
      this.meta.removeTag('property="og:image:alt"');
    }
    const date = displayDate(n);
    if (date) this.meta.updateTag({ property: 'article:published_time', content: date });
  }

}
