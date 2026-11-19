import { DestroyRef, Directive, ElementRef, PLATFORM_ID, afterNextRender, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Apparition discrète au défilement (fondu + 8 px, une seule fois).
 * Rien n'est masqué côté serveur ni pour les éléments déjà visibles au
 * chargement ; désactivé si l'utilisateur réduit les animations.
 * Styles : `.reveal` / `.reveal.is-visible` dans styles.css.
 */
@Directive({ selector: '[appReveal]' })
export class RevealDirective {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined'
        || matchMedia('(prefers-reduced-motion: reduce)').matches
        || el.getBoundingClientRect().top < innerHeight) return;
      el.classList.add('reveal');
      const io = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        el.classList.add('is-visible');
        io.disconnect();
      }, { rootMargin: '0px 0px -8% 0px' });
      io.observe(el);
      destroyRef.onDestroy(() => io.disconnect());
    });
  }
}
