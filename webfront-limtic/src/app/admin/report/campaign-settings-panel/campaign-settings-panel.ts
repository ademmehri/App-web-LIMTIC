import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';

import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';
import { CampaignSettings, CarryOverPreview, ReportCampaignDetail, SectionAssignment, SectionCode, SectionProgress } from '../../../models/report.model';
import { ReportService } from '../../../services/report.service';
import { SECTION_BY_CODE } from '../../../report/report-sections';
import { SidePanel } from '../../ui/side-panel/side-panel';
import { PickOption } from '../../ui/person-picker/person-picker';
import { dateTime, plural } from '../report-format';

type DateKey = 'ouverture' | 'finSaisie' | 'finRevue' | 'cloturePrevue' | 'arreteBudget';

const DATES: { key: DateKey; label: string; hint?: string }[] = [
  { key: 'ouverture', label: 'Ouverture de la saisie' },
  { key: 'finSaisie', label: 'Fin de la saisie' },
  { key: 'finRevue', label: 'Fin de la revue' },
  { key: 'cloturePrevue', label: 'Clôture prévue' },
  { key: 'arreteBudget', label: 'Arrêté du budget (F18)', hint: 'Le 31 octobre par défaut.' },
];

/** Délais de relance proposés (jours avant l'échéance). */
const REMINDER_DAYS = [14, 7, 3, 2, 1];
const ADMINISTRATION = 'Administration du laboratoire';

/**
 * Paramètres de la campagne (direction et super-administrateur) : dates, responsables des rubriques et
 * « Néant », relances automatiques, reprise des données permanentes de l'année précédente.
 */
@Component({
  selector: 'app-campaign-settings-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, SidePanel],
  templateUrl: './campaign-settings-panel.html',
  styleUrl: './campaign-settings-panel.css',
})
export class CampaignSettingsPanel implements OnInit {
  private readonly service = inject(ReportService);
  private readonly toast = inject(ToastService);

  readonly campaign = input.required<ReportCampaignDetail>();
  readonly sections = input<SectionProgress[] | null>(null);
  readonly people = input<PickOption[]>([]);
  readonly busy = input(false);

  readonly save = output<CampaignSettings>();
  readonly closed = output<void>();

  protected readonly dates = DATES;
  protected readonly reminderDays = REMINDER_DAYS;
  protected readonly administration = ADMINISTRATION;
  protected readonly label = (code: SectionCode) => SECTION_BY_CODE.get(code)?.nom ?? code;

  private readonly initial = signal('');
  protected readonly form = signal<CampaignSettings | null>(null);
  protected readonly submitted = signal(false);
  protected readonly preview = signal<CarryOverPreview | null>(null);
  protected readonly previewError = signal<string | null>(null);
  protected readonly carrying = signal(false);

  ngOnInit(): void {
    const p = this.campaign().parametres;
    const value: CampaignSettings = {
      ...p,
      arreteBudget: p.arreteBudget ?? `${this.campaign().annee}-10-31`,
      rubriques: p.rubriques.map(r => ({ ...r, responsable: r.responsable ? { ...r.responsable } : null })),
      relances: { actives: p.relances.actives, joursAvant: [...p.relances.joursAvant] },
    };
    this.form.set(value);
    this.initial.set(JSON.stringify(value));
  }

  protected readonly dirty = computed(() => !!this.form() && JSON.stringify(this.form()) !== this.initial());

  protected readonly errors = computed(() => {
    const f = this.form();
    const e: Partial<Record<DateKey | 'relances', string>> = {};
    if (!f) return e;
    const before = (a: string | null, b: string | null) => !a || !b || a < b;
    const notAfter = (a: string | null, b: string | null) => !a || !b || a <= b;
    if (!before(f.ouverture, f.finSaisie)) e.finSaisie = 'La fin de la saisie doit suivre l’ouverture.';
    if (!notAfter(f.finSaisie, f.finRevue)) e.finRevue = 'La fin de la revue ne peut pas précéder la fin de la saisie.';
    if (!notAfter(f.finRevue, f.cloturePrevue)) e.cloturePrevue = 'La clôture ne peut pas précéder la fin de la revue.';
    if (f.arreteBudget && !f.arreteBudget.startsWith(String(this.campaign().annee))) e.arreteBudget = `L’arrêté du budget doit tomber en ${this.campaign().annee}.`;
    if (f.relances.actives && !f.relances.joursAvant.length) e.relances = 'Choisissez au moins un rappel, ou désactivez les relances.';
    return e;
  });
  protected readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  protected readonly counts = computed(() => {
    const map = new Map((this.sections() ?? []).map(s => [s.code, s.total]));
    return (code: SectionCode) => map.get(code) ?? 0;
  });
  protected readonly assignedCount = computed(() => (this.form()?.rubriques ?? []).filter(r => r.responsable || r.neant).length);

  protected setDate(key: DateKey, e: Event): void {
    const v = (e.target as HTMLInputElement).value || null;
    this.form.update(f => (f ? { ...f, [key]: v } : f));
  }

  protected setOwner(code: SectionCode, e: Event): void {
    const key = (e.target as HTMLSelectElement).value;
    const opt = this.people().find(p => p.key === key);
    const responsable = key === '' ? null : key === '__admin' ? { nom: ADMINISTRATION, slug: null } : opt ? { nom: opt.name, slug: opt.key } : null;
    this.patchRow(code, { responsable });
  }

  protected setNeant(code: SectionCode, e: Event): void {
    this.patchRow(code, { neant: (e.target as HTMLInputElement).checked });
  }

  protected ownerKey(r: SectionAssignment): string {
    if (!r.responsable) return '';
    if (!r.responsable.slug) return r.responsable.nom === ADMINISTRATION ? '__admin' : `__name:${r.responsable.nom}`;
    return r.responsable.slug;
  }

  /** Responsable actuel absent de la liste (ancien membre…) : proposé quand même. */
  protected extraOption(r: SectionAssignment): PickOption | null {
    const key = this.ownerKey(r);
    if (!key || key === '__admin' || this.people().some(p => p.key === key)) return null;
    return { key, name: r.responsable!.nom };
  }

  protected toggleReminders(e: Event): void {
    const on = (e.target as HTMLInputElement).checked;
    this.form.update(f => (f ? { ...f, relances: { ...f.relances, actives: on } } : f));
  }

  protected toggleDay(d: number): void {
    this.form.update(f => {
      if (!f) return f;
      const has = f.relances.joursAvant.includes(d);
      const jours = has ? f.relances.joursAvant.filter(x => x !== d) : [...f.relances.joursAvant, d].sort((a, b) => b - a);
      return { ...f, relances: { ...f.relances, joursAvant: jours } };
    });
  }

  protected loadPreview(): void {
    this.previewError.set(null);
    this.carrying.set(true);
    this.service.carryOver(this.campaign().annee, true).subscribe({
      next: p => { this.preview.set(p); this.carrying.set(false); },
      error: err => {
        this.carrying.set(false);
        this.previewError.set(err instanceof Error && err.message === '404'
          ? `Aucune campagne ${this.campaign().annee - 1} : rien à reprendre.`
          : httpErrorMessage(err, 'L’aperçu de la reprise n’est pas disponible.'));
      },
    });
  }

  protected confirmCarryOver(): void {
    this.carrying.set(true);
    this.service.carryOver(this.campaign().annee, false).subscribe({
      next: p => {
        this.carrying.set(false);
        this.preview.set(null);
        this.toast.success(`Données permanentes de ${p.source} reprises (${plural(p.elements.reduce((n, x) => n + x.nombre, 0), 'élément', 'éléments')}).`);
      },
      error: err => { this.carrying.set(false); this.toast.error(httpErrorMessage(err, 'La reprise a échoué.')); },
    });
  }

  protected submit(): void {
    this.submitted.set(true);
    const f = this.form();
    if (!f || this.hasErrors()) return;
    this.save.emit(f);
  }

  /** Après enregistrement : l'état courant devient la référence (fermeture sans confirmation). */
  markSaved(): void {
    this.initial.set(JSON.stringify(this.form()));
    this.submitted.set(false);
  }

  private patchRow(code: SectionCode, patch: Partial<SectionAssignment>): void {
    this.form.update(f => (f ? { ...f, rubriques: f.rubriques.map(r => (r.code === code ? { ...r, ...patch } : r)) } : f));
  }

  protected readonly dateTime = dateTime;
}
