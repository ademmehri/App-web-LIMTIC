import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';

import { ContactMessage } from '../../../models/event.model';
import { ContactAnalysis, IaAssistant } from '../../../services/ia-assistant.service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { Avatar } from '../../ui/avatar/avatar';
import { InternalNote } from '../internal-note/internal-note';
import { fullDate, messageTitle, subjectLabel } from '../message-format';

/**
 * Message ouvert : expéditeur, date, texte brut (jamais interprété comme du HTML),
 * informations, actions et note interne.
 */
@Component({
  selector: 'app-message-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, InternalNote],
  templateUrl: './message-detail.html',
  styleUrls: ['./message-detail.css', './message-detail-actions.css'],
})
export class MessageDetail {
  readonly message = input.required<ContactMessage>();
  /** Nom de l'axe concerné (le message ne porte que son identifiant). */
  readonly axis = input<string | null>(null);
  readonly busy = input(false);
  readonly noteBusy = input(false);

  readonly reply = output<void>();
  readonly toggleRead = output<void>();
  readonly toggleDone = output<void>();
  readonly toggleArchive = output<void>();
  readonly remove = output<void>();
  readonly copy = output<void>();
  readonly saveNote = output<string>();
  readonly back = output<void>();

  protected readonly title = computed(() => messageTitle(this.message(), 220));
  protected readonly subject = computed(() => subjectLabel(this.message().objet));
  protected readonly date = computed(() => fullDate(this.message().recuLe));

  // ── Tri par l'IA (point 5) : catégorie, résumé, réponse type à relire ──
  private readonly ia = inject(IaAssistant);
  private readonly toast = inject(ToastService);
  protected readonly iaOn = this.ia.available;
  protected readonly analysing = signal(false);
  protected readonly analysis = signal<ContactAnalysis | null>(null);
  protected readonly categoryLabel: Record<ContactAnalysis['categorie'], string> = {
    PARTENARIAT: 'Partenariat', CANDIDATURE: 'Candidature', PRESSE: 'Presse', INFORMATION: 'Demande d’information', SPAM: 'Indésirable', AUTRE: 'Autre',
  };

  constructor() {
    // Un autre message ouvert : l'analyse précédente ne vaut plus.
    effect(() => { this.message().id; this.analysis.set(null); this.analysing.set(false); });
  }

  protected analyse(): void {
    const id = this.message().id;
    if (this.analysing()) return;
    this.analysing.set(true);
    this.ia.analyseContact(id).subscribe({
      next: a => { if (this.message().id === id) { this.analysing.set(false); this.analysis.set(a); } },
      error: err => { this.analysing.set(false); this.toast.error(httpErrorMessage(err, 'L’analyse du message a échoué.')); },
    });
  }

  protected copyReply(text: string): void {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(
      () => this.toast.success('Réponse copiée : collez-la dans votre messagerie et relisez-la.'),
      () => this.toast.error('La copie a échoué.'),
    );
  }
}
