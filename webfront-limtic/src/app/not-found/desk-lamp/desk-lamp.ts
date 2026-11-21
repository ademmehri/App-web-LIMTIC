import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, PLATFORM_ID, afterNextRender, inject, input,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/** Pivot de l'abat-jour dans le repère du SVG, et direction de repos de la lumière (degrés, repère écran). */
const PIVOT = { x: 128, y: 86 };
const REST_ANGLE = 130;
const FOLLOW_MAX = 12;
const SWAY = 4;

/**
 * Lampe de bureau articulée (SVG original, décoratif). Dans le navigateur : allumage en grésillant,
 * balancement lent de l'abat-jour, suivi amorti du pointeur (souris), extinction et rallumage au
 * clic. Avec `prefers-reduced-motion`, la lampe reste allumée et immobile. Le bruit d'interrupteur
 * (`sound`) est désactivé par défaut.
 */
@Component({
  selector: 'app-desk-lamp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './desk-lamp.html',
  styleUrl: './desk-lamp.css',
  host: { 'aria-hidden': 'true', '(click)': 'toggle()' },
})
export class DeskLamp {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly sound = input(false);

  private reduced = true;
  private busy = false;
  private animations: Animation[] = [];
  private frame = 0;
  private current = 0;
  private target = 0;

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || typeof this.host.animate !== 'function';
      if (this.reduced) return;
      this.flicker(800).then(() => this.sway());
      if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
        addEventListener('pointermove', this.onPointer, { passive: true });
      }
      destroyRef.onDestroy(() => {
        removeEventListener('pointermove', this.onPointer);
        cancelAnimationFrame(this.frame);
        this.animations.forEach(a => a.cancel());
      });
    });
  }

  /** Clin d'œil : extinction puis rallumage. */
  protected toggle(): void {
    if (this.reduced || this.busy) return;
    this.busy = true;
    this.click();
    const off = this.lights().map(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }));
    Promise.all(off.map(a => a.finished)).then(() => setTimeout(() => {
      this.click();
      off.forEach(a => a.cancel());
      this.flicker(520).then(() => { this.busy = false; });
    }, 520), () => undefined);
  }

  /** Grésillement : quelques sauts d'intensité rapides avant la pleine lumière. */
  private flicker(duration: number): Promise<unknown> {
    const frames = [{ opacity: 0 }, { opacity: 0.9, offset: 0.18 }, { opacity: 0.1, offset: 0.3 }, { opacity: 0.85, offset: 0.5 },
      { opacity: 0.25, offset: 0.62 }, { opacity: 1 }];
    const list = this.lights().map(el => el.animate(frames, { duration, easing: 'linear' }));
    this.animations.push(...list);
    return Promise.all(list.map(a => a.finished)).catch(() => undefined);
  }

  private sway(): void {
    const a = this.part('.sway').animate(
      [{ transform: `rotate(${-SWAY}deg)` }, { transform: `rotate(${SWAY}deg)` }],
      { duration: 3000, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' },
    );
    this.animations.push(a);
  }

  private readonly onPointer = (e: PointerEvent): void => {
    const svg = this.part('svg').getBoundingClientRect();
    const scale = svg.width / 220;
    const px = svg.left + PIVOT.x * scale;
    const py = svg.top + PIVOT.y * scale;
    let delta = (Math.atan2(e.clientY - py, e.clientX - px) * 180) / Math.PI - REST_ANGLE;
    delta = ((delta + 540) % 360) - 180;
    this.target = Math.max(-FOLLOW_MAX, Math.min(FOLLOW_MAX, delta));
    if (!this.frame) this.frame = requestAnimationFrame(this.step);
  };

  private readonly step = (): void => {
    this.current += (this.target - this.current) * 0.08;
    this.part('.aim').style.transform = `rotate(${this.current.toFixed(2)}deg)`;
    this.frame = Math.abs(this.target - this.current) > 0.05 ? requestAnimationFrame(this.step) : 0;
  };

  private click(): void {
    if (!this.sound()) return;
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 1800;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.04);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
    osc.onended = () => ctx.close();
  }

  private lights(): HTMLElement[] {
    return Array.from(this.host.querySelectorAll<HTMLElement>('.light'));
  }

  private part<T extends Element = HTMLElement>(selector: string): T & HTMLElement {
    return this.host.querySelector(selector) as T & HTMLElement;
  }
}
