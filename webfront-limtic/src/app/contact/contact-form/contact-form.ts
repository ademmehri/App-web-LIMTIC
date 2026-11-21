import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon } from '../../shared/icon/icon';
import { ContactService } from '../../services/contact.service';
import { ContactSubject } from '../../models/event.model';
import { PRIVACY_LINK } from '../../data/site-links';
import { Captcha } from '../captcha/captcha';

export const SUBJECTS: { value: ContactSubject; label: string }[] = [
  { value: 'these', label: 'Thèse de doctorat' },
  { value: 'mastere', label: 'Mastère de recherche' },
  { value: 'stage', label: 'Stage' },
  { value: 'collaboration', label: 'Collaboration scientifique' },
  { value: 'presse', label: 'Presse' },
  { value: 'donnees-personnelles', label: 'Données personnelles' },
  { value: 'autre', label: 'Autre' },
];

type Field = 'nom' | 'email' | 'telephone' | 'objet' | 'message' | 'consentement' | 'captcha';

const MESSAGE_MAX = 2000;
/** Délai minimal avant envoi : un humain ne remplit pas le formulaire en moins de 3 s. */
const MIN_DELAY_MS = 3000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9 ().-]{6,20}$/;

/** Formulaire de contact : validation à la sortie de chaque champ puis à l'envoi. */
@Component({
  selector: 'app-contact-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Captcha],
  templateUrl: './contact-form.html',
  styleUrl: './contact-form.css',
})
export class ContactForm {
  /** Objet prérempli depuis l'URL (?sujet=these). */
  readonly subject = input<ContactSubject | ''>('');
  /** Axe concerné (?axe=slug) et son nom affiché. */
  readonly axis = input<{ slug: string; nom: string } | null>(null);

  private readonly service = inject(ContactService);
  private readonly root = viewChild.required<ElementRef<HTMLFormElement>>('form');
  private readonly captchaRef = viewChild(Captcha);
  private readonly mountedAt = Date.now();

  protected readonly subjects = SUBJECTS;
  protected readonly max = MESSAGE_MAX;
  protected readonly privacy = PRIVACY_LINK;

  protected readonly nom = signal('');
  protected readonly email = signal('');
  protected readonly telephone = signal('');
  protected readonly objet = signal<ContactSubject | ''>('');
  protected readonly message = signal('');
  protected readonly consent = signal(false);
  protected readonly token = signal<string | null>(null);
  protected readonly honeypot = signal('');

  protected readonly touched = signal<ReadonlySet<Field>>(new Set());
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly sendError = signal<string | null>(null);
  /** Annonce aux lecteurs d'écran lors d'un envoi incomplet. */
  protected readonly announce = signal('');

  protected readonly selectedSubject = computed(() => this.objet() || this.subject());

  protected readonly errors = computed<Partial<Record<Field, string>>>(() => {
    const e: Partial<Record<Field, string>> = {};
    if (this.nom().trim().length < 2) e.nom = 'Indiquez votre nom complet.';
    if (!this.email().trim()) e.email = 'Indiquez votre adresse e-mail.';
    else if (!EMAIL.test(this.email().trim())) e.email = 'Cette adresse e-mail ne semble pas valide (exemple : nom@domaine.tn).';
    if (this.telephone().trim() && !PHONE.test(this.telephone().trim())) e.telephone = 'Ce numéro de téléphone ne semble pas valide.';
    if (!this.selectedSubject()) e.objet = 'Choisissez l’objet de votre message.';
    if (this.message().trim().length < 10) e.message = 'Votre message doit contenir au moins 10 caractères.';
    else if (this.message().length > MESSAGE_MAX) e.message = `Votre message dépasse ${MESSAGE_MAX} caractères.`;
    if (!this.consent()) e.consentement = 'Votre accord est nécessaire pour traiter la demande.';
    if (!this.token()) e.captcha = 'Confirmez que vous n’êtes pas un robot.';
    return e;
  });

  protected error(field: Field): string | null {
    return this.touched().has(field) ? this.errors()[field] ?? null : null;
  }

  protected blur(field: Field): void {
    this.touched.update(s => new Set(s).add(field));
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected setToken(t: string | null): void {
    this.token.set(t);
    if (t) this.blur('captcha');
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.sending()) return;
    this.touched.set(new Set(['nom', 'email', 'telephone', 'objet', 'message', 'consentement', 'captcha']));
    const fields = Object.keys(this.errors()) as Field[];
    const first = fields[0];
    this.announce.set(fields.length ? `Le formulaire contient ${fields.length} erreur${fields.length > 1 ? 's' : ''}.` : '');
    if (first) {
      this.root().nativeElement.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
      return;
    }
    // Pot de miel rempli : on simule un envoi réussi sans rien transmettre
    if (this.honeypot()) {
      this.sent.set(true);
      return;
    }
    const elapsed = Date.now() - this.mountedAt;
    if (elapsed < MIN_DELAY_MS) {
      this.sendError.set('Merci de patienter quelques secondes avant d’envoyer votre message.');
      return;
    }
    this.sending.set(true);
    this.sendError.set(null);
    const phone = this.telephone().trim();
    this.service.send({
      nom: this.nom().trim(),
      email: this.email().trim(),
      telephone: phone ? (phone.startsWith('+') ? phone : `+216 ${phone}`) : null,
      objet: this.selectedSubject() as ContactSubject,
      axe: this.axis()?.slug ?? null,
      message: this.message().trim(),
      consentement: true,
      captcha: this.token()!,
      siteWeb: this.honeypot(),
      dureeSaisie: elapsed,
    }).subscribe({
      next: () => {
        this.sending.set(false);
        this.sent.set(true);
      },
      error: () => {
        this.sending.set(false);
        this.sendError.set('L’envoi a échoué. Votre message est conservé : vérifiez votre connexion puis réessayez.');
        this.captchaRef()?.reset();
      },
    });
  }
}
