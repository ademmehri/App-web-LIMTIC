import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { PublicationResponse } from '../../../models/publication.model';
import { IaAssistant } from '../../../services/ia-assistant.service';
import { PublicationService } from '../../../services/publication-service';
import { Icon } from '../../../shared/icon/icon';
import { ToastService, httpErrorMessage } from '../../../shared/toast/toast.service';

interface IaResult {
  motsCles?: string[];
  resume?: string;
  classification?: string;
  explication?: string;
  recommandations?: string[];
  score?: number;
}

type Kind = 'analyser' | 'classifier' | 'resumer';

/** Score de recommandation 0–100 (règles reprises à l'identique de l'ancien tableau de bord). */
export function iaScore(res: { motsCles?: string[]; resume?: string; classification?: string; recommandations?: string[] }): number {
  let score = 50;
  if ((res.motsCles?.length ?? 0) >= 3) score += 15;
  if ((res.resume?.length ?? 0) > 100) score += 15;
  if (res.classification) score += 10;
  const text = [...(res.recommandations ?? []), res.resume ?? ''].join(' ').toLowerCase();
  ['insuffisant', 'incomplet', 'manque', 'faible', 'rejeté', 'incorrect'].forEach(w => { if (text.includes(w)) score -= 12; });
  ['excellent', 'pertinent', 'complet', 'rigoureux', 'publier', 'recommandé'].forEach(w => { if (text.includes(w)) score += 8; });
  return Math.max(0, Math.min(100, score));
}

/** Panneau « Analyse IA » : Analyser, Classifier, Résumer et recommandation de décision. */
@Component({
  selector: 'app-ia-analysis',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './ia-analysis.html',
  styleUrl: './ia-analysis.css',
})
export class IaAnalysis {
  private readonly ia = inject(PublicationService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly status = inject(IaAssistant);

  constructor() {
    this.status.check();
  }

  readonly publication = input.required<PublicationResponse>();
  readonly canDecide = input(false);
  readonly accept = output<void>();
  readonly reject = output<void>();

  protected readonly result = signal<IaResult | null>(null);
  protected readonly busy = signal<Kind | null>(null);

  protected readonly recommendation = computed(() => {
    const s = this.result()?.score;
    if (s === undefined) return null;
    if (s >= 75) return { tone: 'publish', icon: 'check' as const, label: 'Publication recommandée', sub: `Score IA : ${s}/100 — la publication semble complète et pertinente.` };
    if (s >= 45) return { tone: 'review', icon: 'alert' as const, label: 'À examiner attentivement', sub: `Score IA : ${s}/100 — certains éléments méritent vérification avant décision.` };
    return { tone: 'reject', icon: 'close' as const, label: 'Publication à rejeter', sub: `Score IA : ${s}/100 — le contenu analysé présente des insuffisances.` };
  });

  protected analyser(): void {
    const p = this.publication();
    this.run('analyser', this.ia.analyser([p.titre, p.resume, ...(p.motsCles ?? [])].join(' ')), res => ({
      motsCles: res.motsCles, resume: res.resume, classification: res.classification, recommandations: res.recommandations, score: iaScore(res),
    }), 'L’analyse IA a échoué.');
  }

  protected classifier(): void {
    const p = this.publication();
    this.run('classifier', this.ia.classifier([p.titre, p.resume].join(' ')), res => ({
      ...(this.result() ?? {}), classification: res.categorie, explication: res.explication,
    }), 'La classification a échoué.');
  }

  protected resumer(): void {
    this.run('resumer', this.ia.resumerParId(this.publication().id), res => ({ ...(this.result() ?? {}), resume: res.resume }), 'Le résumé IA a échoué.');
  }

  private run<T>(kind: Kind, call: Observable<T>, toResult: (res: T) => IaResult, error: string): void {
    this.busy.set(kind);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => { this.result.set(toResult(res)); this.busy.set(null); },
      error: err => { this.busy.set(null); this.toast.error(httpErrorMessage(err, error)); },
    });
  }
}
