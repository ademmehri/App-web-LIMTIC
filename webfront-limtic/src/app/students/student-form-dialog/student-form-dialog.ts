import { ChangeDetectionStrategy, Component, OnInit, computed, input, output, signal } from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { ResearchAxis, ResearcherSummary } from '../../models/researcher.model';
import {
  AdminStudent, StudentInput, StudentType, ValidationStatus, isDoctorant,
} from '../../models/student.model';
import { VALIDATION_LABEL, WORDING, supervisorsOf } from '../student-labels';
import { ModalDialog } from '../modal-dialog';

const DEFAULT_SCHOOL = 'ISI, Université de Tunis El Manar';

type Field = 'prenom' | 'nom' | 'sujet' | 'encadrant' | 'dateInscription' | 'promotion' | 'cin';

/** Ajout ou modification d'une fiche (administration). */
@Component({
  selector: 'app-student-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './student-form-dialog.html',
  styleUrls: ['../../publications/cite-dialog/cite-dialog.css', '../student-dialog.css', '../student-buttons.css'],
})
export class StudentFormDialog extends ModalDialog implements OnInit {
  readonly type = input.required<StudentType>();
  /** Fiche à modifier ; `null` pour un ajout. */
  readonly student = input<AdminStudent | null>(null);
  readonly researchers = input.required<ResearcherSummary[]>();
  readonly axes = input.required<ResearchAxis[]>();
  readonly save = output<StudentInput>();

  protected readonly validations = Object.entries(VALIDATION_LABEL) as [ValidationStatus, string][];
  protected readonly wording = computed(() => WORDING[this.type()]);
  protected readonly title = computed(() =>
    this.student() ? 'Modifier la fiche' : this.wording().add);

  protected readonly prenom = signal('');
  protected readonly nom = signal('');
  protected readonly sujet = signal('');
  protected readonly encadrant = signal('');
  protected readonly coEncadrant = signal('');
  protected readonly axe = signal('');
  protected readonly etablissement = signal(DEFAULT_SCHOOL);
  protected readonly dateInscription = signal('');
  protected readonly anneeThese = signal('');
  protected readonly promotion = signal('');
  protected readonly cin = signal('');
  protected readonly validation = signal<ValidationStatus>('BROUILLON');
  protected readonly submitted = signal(false);

  protected readonly fieldErrors = computed(() => {
    const e: Partial<Record<Field, string>> = {};
    if (!this.prenom().trim()) e.prenom = 'Indiquez le prénom.';
    if (!this.nom().trim()) e.nom = 'Indiquez le nom.';
    if (!this.sujet().trim()) e.sujet = `Indiquez le sujet ${this.type() === 'doctorants' ? 'de thèse' : 'du mémoire'}.`;
    if (!this.encadrant()) e.encadrant = `Choisissez le ${this.wording().supervisor.toLowerCase()}.`;
    if (!this.dateInscription()) e.dateInscription = 'Indiquez la date d’inscription.';
    if (this.promotion() && !/^\d{4}-\d{4}$/.test(this.promotion())) e.promotion = 'Format attendu : 2025-2026.';
    if (this.cin() && !/^\d{8}$/.test(this.cin())) e.cin = 'Le CIN comporte 8 chiffres.';
    return e;
  });
  protected readonly errorList = computed(() => Object.values(this.fieldErrors()));

  /** Préremplit le formulaire avec la fiche à modifier. */
  ngOnInit(): void {
    const s = this.student();
    if (!s) return;
    this.prenom.set(s.prenom);
    this.nom.set(s.nom);
    this.sujet.set(s.sujet);
    this.encadrant.set(supervisorsOf(s)[0]?.slug ?? '');
    this.coEncadrant.set(s.coEncadrants[0]?.slug ?? '');
    this.axe.set(s.axe?.slug ?? '');
    this.etablissement.set(s.etablissement);
    this.dateInscription.set(s.dateInscription);
    this.anneeThese.set(isDoctorant(s) ? String(s.anneeThese) : '');
    this.promotion.set(isDoctorant(s) ? '' : s.promotion);
    this.cin.set(s.cin ?? '');
    this.validation.set(s.validation);
  }

  protected invalid(field: Field): boolean {
    return this.submitted() && !!this.fieldErrors()[field];
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    if (this.errorList().length || this.busy()) return;
    const doctorant = this.type() === 'doctorants';
    // un doctorant peut avoir plusieurs directeurs : les autres sont conservés
    const others = doctorant && this.student() ? supervisorsOf(this.student()!).slice(1).flatMap(p => (p.slug ? [p.slug] : [])) : [];
    this.save.emit({
      prenom: this.prenom().trim(),
      nom: this.nom().trim(),
      sujet: this.sujet().trim(),
      encadrants: [this.encadrant(), ...others.filter(s => s !== this.encadrant())],
      coEncadrants: this.coEncadrant() && this.coEncadrant() !== this.encadrant() ? [this.coEncadrant()] : [],
      axe: this.axe() || null,
      etablissement: this.etablissement().trim() || DEFAULT_SCHOOL,
      dateInscription: this.dateInscription(),
      anneeThese: doctorant && this.anneeThese() ? Number(this.anneeThese()) : null,
      promotion: doctorant ? null : this.promotion() || null,
      cin: this.cin() || null,
      validation: this.validation(),
    });
  }
}
