import { Directive, ElementRef, OnDestroy, OnInit, PLATFORM_ID, inject, output } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** Émet `inView` quand l'élément devient visible (chargement progressif d'une liste défilante). */
@Directive({ selector: '[appInView]' })
export class InView implements OnInit, OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private observer: IntersectionObserver | null = null;

  readonly inView = output<void>();

  ngOnInit(): void {
    if (!this.browser || typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) this.inView.emit();
    }, { rootMargin: '0px 0px 120px 0px' });
    this.observer.observe(this.el.nativeElement);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
