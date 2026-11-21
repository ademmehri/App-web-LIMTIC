import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

import { LabPhoto, LabVideo, LabWorkItem } from '../../models/lab.model';
import { Icon } from '../../shared/icon/icon';

/** Identifiant d'une vidéo YouTube (youtu.be/…, watch?v=…, embed/…, shorts/…). */
export function youtubeId(url: string): string | null {
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/.exec(url);
  return m ? m[1] : null;
}

/**
 * « Comment nous travaillons » : carte média (vidéo chargée seulement au clic, YouTube en mode
 * youtube-nocookie ; sinon une photo, sans bouton) puis les blocs de fonctionnement.
 */
@Component({
  selector: 'app-how-we-work',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './how-we-work.html',
  styleUrl: './how-we-work.css',
})
export class HowWeWork {
  readonly subtitle = input('');
  readonly video = input<LabVideo | null>(null);
  readonly photo = input<LabPhoto | null>(null);
  readonly items = input<LabWorkItem[]>([]);

  private readonly sanitizer = inject(DomSanitizer);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly playing = signal(false);

  protected readonly ytId = computed(() => {
    const v = this.video();
    return v?.type === 'YOUTUBE' ? youtubeId(v.url) : null;
  });
  protected readonly playable = computed(() => !!this.video() && (this.video()!.type === 'FICHIER' || !!this.ytId()));
  protected readonly cover = computed(() => {
    const v = this.video();
    if (v?.couverture) return v.couverture;
    const id = this.ytId();
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : this.photo()?.url ?? null;
  });
  protected readonly embed = computed<SafeResourceUrl | null>(() => {
    const id = this.ytId();
    return id ? this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`) : null;
  });
  protected readonly visibleItems = computed(() => this.items().filter(i => i.titre.trim()));

  protected play(): void {
    this.playing.set(true);
    afterNextRender(() => {
      const el = this.host.nativeElement.querySelector<HTMLVideoElement | HTMLIFrameElement>('video, iframe');
      el?.focus();
      if (el instanceof HTMLVideoElement) el.play().catch(() => undefined);
    }, { injector: this.injector });
  }
}
