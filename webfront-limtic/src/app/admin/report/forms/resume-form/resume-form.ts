import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { ResumeForm as Resume } from '../../../../models/report.model';
import { AxisService } from '../../../../services/axis.service';
import { BilanDraft, IaAssistant } from '../../../../services/ia-assistant.service';
import { ReportService } from '../../../../services/report.service';
import { RECORD_STATE_LABEL } from '../../../../report/campaign-rules';
import { UnsavedChangesBar } from '../../../settings/unsaved-changes-bar/unsaved-changes-bar';
import { StatusPill } from '../../../ui/status-pill/status-pill';
import { dateTime } from '../../report-format';
import { FormSection } from '../form-section/form-section';
import { STATE_TONE } from '../section-table/section-table';

type Key = 'historique' | 'thematiques' | 'bilan';
const LIMIT = 500;

const PARTS: { key: Key; title: string; help: string }[] = [
  { key: 'historique', title: 'Historique', help: 'Création de la structure, évolutions marquantes, rattachement.' },
  { key: 'thematiques', title: 'Thématiques de recherche', help: 'Axes et thèmes étudiés ; peut reprendre les axes de recherche du site.' },
  { key: 'bilan', title: 'Bilan de l’année', help: 'Faits marquants et résultats de l’année du rapport.' },
];

/**
 * F2 « Résumé » : trois textes de 500 caractères au plus (compteur, rouge au-delà, enregistrement bloqué),
 * thématiques reprises des axes à la demande. Rédigé par la direction ; barre des modifications non
 * enregistrées et soumission pour validation.
 */
@Component({
  selector: 'app-resume-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FormSection, UnsavedChangesBar, StatusPill],
  templateUrl: './resume-form.html',
  styleUrl: './resume-form.css',
})
export class ResumeForm implements OnInit {
  private readonly service = inject(ReportService);
  private readonly axes = inject(AxisService);
  private readonly toast = inject(ToastService);
  protected readonly ia = inject(IaAssistant);

  readonly year = input.required<number>();
  readonly me = input('');
  /** Direction, super-administrateur ou responsable de F2. */
  readonly canEdit = input(false);
  readonly readOnly = input(false);

  readonly changed = output<void>();

  protected readonly parts = PARTS;
  protected readonly limit = LIMIT;
  protected readonly stateLabel = RECORD_STATE_LABEL;
  protected readonly stateTone = STATE_TONE;
  protected readonly dateTime = dateTime;

  protected readonly data = signal<Resume | null>(null);
  protected readonly error = signal(false);
  protected readonly v = signal<Record<Key, string>>({ historique: '', thematiques: '', bilan: '' });
  private readonly initial = signal('');
  protected readonly busy = signal(false);
  protected readonly loadingAxes = signal(false);
  /** Point 4 : premier jet du bilan proposé par l'IA, affiché avant d'être repris. */
  protected readonly drafting = signal(false);
  protected readonly draft = signal<BilanDraft | null>(null);

  protected readonly editable = computed(() => this.canEdit() && !this.readOnly() && this.data()?.etat !== 'VERROUILLE' && this.data()?.etat !== 'SOUMIS');
  protected readonly dirty = computed(() => JSON.stringify(this.v()) !== this.initial());
  protected readonly over = computed(() => PARTS.filter(p => this.v()[p.key].length > LIMIT).map(p => p.key));
  protected readonly empty = computed(() => PARTS.filter(p => !this.v()[p.key].trim()).length);

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.service.resume(this.year()).subscribe({
      next: d => {
        this.data.set(d);
        const v = { historique: d.historique, thematiques: d.thematiques, bilan: d.bilan };
        this.v.set(v);
        this.initial.set(JSON.stringify(v));
      },
      error: () => this.error.set(true),
    });
  }

  protected set(key: Key, e: Event): void {
    const value = (e.target as HTMLTextAreaElement).value;
    this.v.update(v => ({ ...v, [key]: value }));
  }

  protected takeAxes(): void {
    this.loadingAxes.set(true);
    this.axes.list().subscribe({
      next: o => {
        this.loadingAxes.set(false);
        const names = o.axes.map(a => a.nom).join(', ');
        if (!names) { this.toast.info('Aucun axe de recherche n’est défini sur le site.'); return; }
        this.v.update(v => ({ ...v, thematiques: v.thematiques.trim() ? `${v.thematiques.trim()}\n${names}` : names }));
      },
      error: () => { this.loadingAxes.set(false); this.toast.error('Les axes de recherche n’ont pas pu être chargés.'); },
    });
  }

  protected draftBilan(): void {
    this.drafting.set(true);
    this.ia.bilan(this.year()).subscribe({
      next: d => { this.drafting.set(false); this.draft.set(d); },
      error: err => { this.drafting.set(false); this.toast.error(httpErrorMessage(err, 'Le premier jet n’a pas pu être rédigé.')); },
    });
  }

  protected useDraft(): void {
    const d = this.draft();
    if (!d) return;
    this.v.update(v => ({ ...v, bilan: d.texte }));
    this.draft.set(null);
  }

  protected discard(): void {
    this.v.set(JSON.parse(this.initial()));
  }

  protected save(submit = false): void {
    if (this.over().length) { this.toast.error('Un texte dépasse 500 caractères : raccourcissez-le avant d’enregistrer.'); return; }
    this.busy.set(true);
    this.service.saveResume(this.year(), this.v(), submit, this.me()).subscribe({
      next: d => {
        this.busy.set(false);
        this.data.set(d);
        this.initial.set(JSON.stringify(this.v()));
        this.toast.success(submit ? 'Résumé soumis pour validation.' : d.etat === 'SOUMIS' ? 'Résumé enregistré : il repasse en attente de validation.' : 'Résumé enregistré.');
        this.changed.emit();
      },
      error: err => { this.busy.set(false); this.toast.error(httpErrorMessage(err, 'L’enregistrement du résumé a échoué.')); },
    });
  }
}
