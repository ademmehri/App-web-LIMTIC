import { Component, signal, OnInit } from '@angular/core';
import { CommonModule }              from '@angular/common';
import { RouterModule, Router }      from '@angular/router';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
  AbstractControl,
} from '@angular/forms';
import { AuthService }                        from '../services/auth-service';
import { ConnexionRequest, InscriptionRequest } from '../models/auth.model';
import { AdminService } from '../services/admin-service';
import { ToastService } from '../shared/toast/toast.service';

type Mode = 'login' | 'register';

@Component({
  selector:    'app-login',
  standalone:  true,
  imports:     [CommonModule, RouterModule, ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrls: ['./login.css', './login-2.css', './login-3.css'],
})
export class Login implements OnInit {
  mode    = signal<Mode>('login');
  loading = signal(false);
  error   = signal<string | null>(null);
  showPwd = signal(false);

  weekDays   = this.buildWeek();
  todayIndex: number;

  domaines: { id: number; nom: string }[] = [];
  selectedDomaineIds = signal<number[]>([]);

  loginForm:    FormGroup;
  registerForm: FormGroup;

  constructor(
    private fb:     FormBuilder,
    private auth:   AuthService,
      private adm:   AdminService,
    private router: Router,
    private toast:  ToastService,
  ) {
    this.todayIndex = new Date().getDay();

    this.loginForm = this.fb.group({
      email:      ['', [Validators.required, Validators.email]],
      motDePasse: ['', [Validators.required, Validators.minLength(6)]],
    });

    this.registerForm = this.fb.group({
      nom:        ['', [Validators.required, Validators.minLength(2)]],
      prenom:     ['', [Validators.required, Validators.minLength(2)]],
      email:      ['', [Validators.required, Validators.email]],
      motDePasse: ['', [Validators.required, Validators.minLength(8)]],
    });
  }

  ngOnInit(): void {
    this.adm.getDomaines().subscribe({
      next:  (data) => (this.domaines = data),
      error: ()     => this.toast.info('Les axes de recherche n’ont pas pu être chargés ; vous pourrez les choisir plus tard dans votre profil.'),
    });
  }

  // ── domaine toggle ──────────────────────────────────────────────────────
  toggleDomaine(id: number): void {
    this.selectedDomaineIds.update(ids =>
      ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]
    );
  }

  isDomaineSelected(id: number): boolean {
    return this.selectedDomaineIds().includes(id);
  }

  // ── mode switch ─────────────────────────────────────────────────────────
  switchTo(m: Mode): void {
    this.mode.set(m);
    this.error.set(null);
    this.selectedDomaineIds.set([]);
    this.loginForm.reset();
    this.registerForm.reset();
  }

  togglePwd(): void { this.showPwd.update(v => !v); }

  // ── submit login ────────────────────────────────────────────────────────
  onLogin(): void {
  if (this.loginForm.invalid) { this.loginForm.markAllAsTouched(); return; }
  this.loading.set(true);
  this.error.set(null);

  const payload: ConnexionRequest = this.loginForm.value;

  this.auth.connecter(payload).subscribe({
    next: () => {
      const user = this.auth.user();
      switch (user?.role) {
        case 'ROLE_UTILISATEUR':
          this.router.navigate(['/publications']);
          break;
        default:
          this.router.navigate(['/admin']);
      }
    },
    error:    (err) => { this.loading.set(false); this.error.set(this.parseError(err)); },
    complete: () => this.loading.set(false),
  });
}

  // ── submit register ─────────────────────────────────────────────────────
  onRegister(): void {
  if (this.registerForm.invalid) { this.registerForm.markAllAsTouched(); return; }
  this.loading.set(true);
  this.error.set(null);

  const payload: InscriptionRequest = {
    nom:        this.registerForm.value.nom,
    prenom:     this.registerForm.value.prenom,
    email:      this.registerForm.value.email,
    motDePasse: this.registerForm.value.motDePasse,
    domaineIds: this.selectedDomaineIds(),   // ← signal → tableau d'ids
  };

  this.auth.inscrire(payload).subscribe({
    next:     () => this.router.navigate(['/publications']),
    error:    (err) => { this.loading.set(false); this.error.set(this.parseError(err)); },
    complete: () => this.loading.set(false),
  });
}

  // ── helpers ─────────────────────────────────────────────────────────────
  field(form: 'login' | 'register', name: string): AbstractControl {
    return (form === 'login' ? this.loginForm : this.registerForm).get(name)!;
  }

  isInvalid(form: 'login' | 'register', name: string): boolean {
    const c = this.field(form, name);
    return c.invalid && (c.dirty || c.touched);
  }

  fieldError(form: 'login' | 'register', name: string): string {
    const c = this.field(form, name);
    if (c.hasError('required'))   return 'Ce champ est obligatoire.';
    if (c.hasError('email'))      return 'Adresse e-mail invalide.';
    if (c.hasError('minlength'))  return `Minimum ${c.errors?.['minlength'].requiredLength} caractères.`;
    return '';
  }

  private buildWeek(): { label: string; num: number }[] {
    const labels = ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'];
    const today  = new Date();
    const start  = new Date(today);
    start.setDate(today.getDate() - today.getDay());
    return labels.map((label, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return { label, num: d.getDate() };
    });
  }

  private parseError(err: any): string {
    if (err?.error?.message) return err.error.message;
    if (err?.status === 401) return 'Email ou mot de passe incorrect.';
    if (err?.status === 409) return 'Cet email est déjà utilisé.';
    if (err?.status === 0)   return 'Impossible de contacter le serveur.';
    return 'Une erreur est survenue. Veuillez réessayer.';
  }
}