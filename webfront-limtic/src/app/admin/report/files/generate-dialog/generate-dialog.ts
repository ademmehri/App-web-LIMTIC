import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, computed, inject, input, output, signal,
} from '@angular/core';

import { Icon } from '../../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../../shared/toast/toast.service';
import { CampaignStatus, FileFormat } from '../../../../models/report.model';
import { ReportUnavailableError } from '../../../../services/report.service';
import { FORMAT_META, FORMAT_ORDER } from '../../../../report/report-output';
import { ReportGeneration } from '../../report-generation.service';
import { plural } from '../../report-format';
import { FormatIcon } from '../format-icon/format-icon';
import { GenerationProgress } from '../generation-progress/generation-progress';

/**
 * « Générer un rapport » : nature (provisoire ou finale), formats, CIN, rappel des règles ; puis la liste des
 * fichiers en production. Fermer la fenêtre n'arrête pas la génération (toast à la fin).
 */
@Component({
  selector: 'app-generate-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, FormatIcon, GenerationProgress],
  templateUrl: './generate-dialog.html',
  styleUrl: './generate-dialog.css',
})
export class GenerateDialog implements OnInit, AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly toast = inject(ToastService);
  private readonly previous = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  protected readonly gen = inject(ReportGeneration);

  readonly year = input.required<number>();
  readonly me = input('');
  /** `null` : contrôles inconnus (chargement ou indisponibles). */
  readonly blocking = input<number | null>(null);
  readonly status = input<CampaignStatus | null>(null);
  readonly canCin = input(false);
  readonly nextNumber = input(1);
  readonly preferFinal = input(false);

  readonly closed = output<void>();
  readonly downloadAll = output<number[]>();

  protected readonly formats = FORMAT_ORDER;
  protected readonly meta = FORMAT_META;
  protected readonly final = signal(false);
  protected readonly chosen = signal<ReadonlySet<FileFormat>>(new Set(['DOCX', 'PDF']));
  protected readonly withCin = signal(false);
  protected readonly sending = signal(false);
  protected readonly tried = signal(false);

  /** Tâche affichée : celle en cours (même ouverte depuis un autre écran) ou celle qui vient de finir. */
  protected readonly task = computed(() => (this.gen.task()?.annee === this.year() ? this.gen.task() : null));
  protected readonly running = computed(() => this.task()?.etat === 'EN_COURS');
  protected readonly finished = computed(() => !!this.task() && !this.running());
  protected readonly readyIds = computed(() => (this.task()?.fichiers ?? []).map(f => f.fichierId).filter((x): x is number => x !== null));

  protected readonly finalBlocked = computed(() => {
    const s = this.status();
    if (s !== 'REVUE' && s !== 'CLOTUREE') return 'Possible quand la campagne est en revue ou clôturée.';
    const b = this.blocking();
    if (b === null) return 'Contrôles en cours de chargement.';
    if (b > 0) return `${plural(b, 'contrôle bloquant restant', 'contrôles bloquants restants')}.`;
    return null;
  });
  protected readonly example = computed(() => {
    const f = [...this.chosen()][0] ?? 'DOCX';
    return `LIMTIC_Rapport_activite_${this.year()}_v${this.nextNumber()}_${this.final() ? 'finale' : 'provisoire'}${this.withCin() ? '_avec_CIN' : ''}.${FORMAT_META[f].ext}`;
  });

  constructor() {
    this.gen.watching.set(true);
  }

  ngOnInit(): void {
    if (this.preferFinal() && !this.finalBlocked()) this.final.set(true);
    if (this.finished()) this.gen.clear();
  }

  ngAfterViewInit(): void {
    this.host.nativeElement.querySelector<HTMLElement>('.dlg input:not([disabled]), .dlg button')?.focus();
  }

  ngOnDestroy(): void {
    this.gen.watching.set(false);
    if (!this.running()) this.gen.clear();
    this.previous?.focus?.();
  }

  protected toggle(f: FileFormat, on: boolean): void {
    this.chosen.update(s => {
      const next = new Set(s);
      if (on) next.add(f); else next.delete(f);
      return next;
    });
  }

  protected submit(): void {
    this.tried.set(true);
    if (!this.chosen().size || (this.final() && this.finalBlocked())) return;
    this.sending.set(true);
    const formats = FORMAT_ORDER.filter(f => this.chosen().has(f));
    this.gen.start(this.year(), { formats, final: this.final(), withCin: this.canCin() && this.withCin() }, this.me()).subscribe({
      next: () => this.sending.set(false),
      error: err => {
        this.sending.set(false);
        const m = err instanceof Error ? err.message : '';
        this.toast.error(err instanceof ReportUnavailableError ? 'Disponible quand le serveur de génération sera prêt.'
          : m === 'final-bloquants' ? 'Version finale refusée : il reste des contrôles bloquants.'
          : m === 'final-statut' ? 'Version finale refusée : la campagne doit être en revue ou clôturée.'
          : httpErrorMessage(err, 'La génération n’a pas pu démarrer.'));
      },
    });
  }

  protected again(): void {
    this.gen.clear();
    this.tried.set(false);
  }

  protected close(): void {
    if (this.running()) this.toast.info('La génération continue : vous serez prévenu quand les fichiers seront prêts.');
    this.closed.emit();
  }

  protected trap(e: KeyboardEvent): void {
    if (e.key === 'Escape') { e.stopPropagation(); this.close(); return; }
    if (e.key !== 'Tab') return;
    const list = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('.dlg button:not([disabled]), .dlg input:not([disabled])'));
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}
