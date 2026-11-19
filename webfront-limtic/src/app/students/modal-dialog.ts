import { Directive, ElementRef, afterNextRender, inject, input, output } from '@angular/core';

/**
 * Base des fenêtres d'administration : `<dialog>` natif ouvert en modal dès
 * l'affichage du composant (piège du focus et touche Échap fournis par le
 * navigateur). Le parent retire le composant à l'émission de `closed`.
 */
@Directive()
export abstract class ModalDialog {
  readonly busy = input(false);
  /** Erreur renvoyée par le serveur, affichée dans la fenêtre. */
  readonly serverError = input<string | null>(null);
  readonly closed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterNextRender(() => this.dialogEl()?.showModal());
  }

  private dialogEl(): HTMLDialogElement | null {
    return this.host.nativeElement.querySelector('dialog');
  }

  protected close(): void {
    const el = this.dialogEl();
    if (el?.open) el.close();
    else this.closed.emit();
  }

  /** Clic sur le fond assombri. */
  protected onDialogClick(event: MouseEvent): void {
    if (event.target === this.dialogEl() && !this.busy()) this.close();
  }

  /** Échap pendant un enregistrement : la fenêtre reste ouverte. */
  protected onCancel(event: Event): void {
    if (this.busy()) event.preventDefault();
  }
}
