import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';

import { AuthResponse } from '../../models/auth.model';
import { AuthService } from '../../services/auth-service';
import { RecommandationService } from '../../services/recommandationservice';
import { SiteSettingsService } from '../../services/site-settings.service';
import { authErrorMessage, destinationAfterLogin } from '../auth-redirect';
import { GoogleAuthService } from '../google-auth.service';
import { AuthMode, AuthModeSwitch } from '../auth-mode-switch/auth-mode-switch';
import { LoginForm } from '../login-form/login-form';
import { RegisterDraft, RegisterForm } from '../register-form/register-form';
import { InterestsStep } from '../interests-step/interests-step';
import { GoogleSigninButton } from '../google-signin-button/google-signin-button';
import { AuthVisualPanel } from '../auth-visual-panel/auth-visual-panel';

type Step = 'form' | 'interests' | 'google-interests';

/**
 * Page de connexion et d'inscription (/auth, `?mode=inscription`, `?redirect=`) : formulaire à gauche, panneau
 * visuel à droite. Connexion classique, inscription en deux étapes et connexion avec Google partagent le même
 * enregistrement de session (`AuthService`) et la même redirection.
 */
@Component({
  selector: 'app-auth-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AuthModeSwitch, LoginForm, RegisterForm, InterestsStep, GoogleSigninButton, AuthVisualPanel],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.css',
})
export class AuthPage {
  private readonly auth = inject(AuthService);
  private readonly interests = inject(RecommandationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  protected readonly site = inject(SiteSettingsService);
  protected readonly googleEnabled = inject(GoogleAuthService).enabled;

  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly mode = computed<AuthMode>(() => (this.query().get('mode') === 'inscription' ? 'inscription' : 'connexion'));
  private readonly redirect = computed(() => this.query().get('redirect'));

  protected readonly step = signal<Step>('form');
  protected readonly draft = signal<RegisterDraft | null>(null);
  protected readonly busy = signal(false);
  protected readonly stepError = signal<string | null>(null);
  protected readonly captcha = signal<string | null>(null);
  protected readonly googleError = signal<string | null>(null);
  protected readonly googleBusy = signal(false);

  protected readonly heading = computed(() => {
    if (this.step() === 'google-interests') return { title: 'Bienvenue', text: 'Votre compte est créé. Une dernière précision pour personnaliser votre espace.' };
    if (this.mode() === 'inscription') return { title: 'Créer un compte', text: 'Suivez les publications, événements et actualités du laboratoire.' };
    return { title: 'Bienvenue', text: 'Connectez-vous pour accéder à votre espace.' };
  });

  constructor() {
    this.title.setTitle(`${this.mode() === 'inscription' ? 'Inscription' : 'Connexion'} · ${this.site.identity().acronyme}`);
  }

  protected setMode(m: AuthMode): void {
    if (m === this.mode() && this.step() === 'form') return;
    this.step.set('form');
    this.draft.set(null);
    this.stepError.set(null);
    this.googleError.set(null);
    this.title.setTitle(`${m === 'inscription' ? 'Inscription' : 'Connexion'} · ${this.site.identity().acronyme}`);
    this.router.navigate([], { relativeTo: this.route, queryParams: { mode: m === 'inscription' ? 'inscription' : null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  // ── Connexion ──────────────────────────────────────────────────────
  protected loggedIn(user: AuthResponse): void {
    this.router.navigateByUrl(destinationAfterLogin(user, this.redirect()));
  }

  // ── Inscription en deux étapes ─────────────────────────────────────
  protected toInterests(d: RegisterDraft): void {
    this.draft.set(d);
    this.stepError.set(null);
    this.step.set('interests');
  }

  protected backToForm(): void {
    this.step.set('form');
  }

  protected register(domaineIds: number[]): void {
    const d = this.draft();
    if (!d || this.busy()) return;
    // Au moins un domaine d'intérêt : il alimente les recommandations (refusé aussi par le back).
    if (!domaineIds.length) {
      this.stepError.set('Choisissez au moins un domaine d’intérêt pour créer votre compte.');
      return;
    }
    if (!this.captcha()) {
      this.stepError.set('Cochez « Je ne suis pas un robot » pour créer votre compte.');
      return;
    }
    this.busy.set(true);
    this.stepError.set(null);
    const { membre, ...compte } = d;
    this.auth.inscrire({ ...compte, domaineIds, captchaToken: this.captcha() }).subscribe({
      // « Je suis membre du LIMTIC » : la demande de rôle chercheur suit directement l'inscription.
      next: user => (membre ? this.router.navigateByUrl('/demande-chercheur') : this.loggedIn(user)),
      error: err => { this.busy.set(false); this.stepError.set(authErrorMessage(err, 'inscription')); },
    });
  }

  // ── Google ─────────────────────────────────────────────────────────
  protected google(credential: string): void {
    if (this.googleBusy()) return;
    this.googleBusy.set(true);
    this.googleError.set(null);
    this.auth.connecterAvecGoogle({ credential }).subscribe({
      next: user => {
        this.googleBusy.set(false);
        if (user.nouveauCompte) { this.step.set('google-interests'); return; }
        this.loggedIn(user);
      },
      error: err => { this.googleBusy.set(false); this.googleError.set(authErrorMessage(err, 'google')); },
    });
  }

  protected saveGoogleInterests(ids: number[]): void {
    if (!ids.length) { this.finishGoogle(); return; }
    this.busy.set(true);
    this.stepError.set(null);
    this.interests.mettreAJourDomaines(ids).subscribe({
      next: () => this.finishGoogle(),
      error: () => { this.busy.set(false); this.stepError.set('Vos centres d’intérêt n’ont pas pu être enregistrés. Réessayez ou passez cette étape.'); },
    });
  }

  protected finishGoogle(): void {
    this.loggedIn(this.auth.user()!);
  }
}
