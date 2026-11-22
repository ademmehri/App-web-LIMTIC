import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import { Icon, IconName } from '../../../shared/icon/icon';
import { SECTION_BY_CODE } from '../../../report/report-sections';
import { SectionCode } from '../../../models/report.model';

const SCREENS: Record<string, { title: string; icon: IconName; text: string }> = {
  formulaires: { title: 'Formulaires du rapport', icon: 'file', text: 'Saisie des 18 rubriques (F1 à F18), ligne par ligne, avec soumission pour validation.' },
  validation: { title: 'File de validation', icon: 'check', text: 'Validation ou rejet motivé des lignes soumises par les contributeurs.' },
  controles: { title: 'Contrôles de cohérence', icon: 'alert', text: 'Erreurs bloquantes et avertissements à corriger avant la version finale.' },
  recapitulatif: { title: 'Récapitulatif complet', icon: 'table', text: 'Tableau récapitulatif du rapport, avec le détail de chaque calcul.' },
  rapports: { title: 'Rapports', icon: 'download', text: 'Génération des versions Word, PDF et Excel, et historique des téléchargements.' },
};

/** Écrans du rapport à venir : page sobre « En préparation », avec retour au tableau de bord. */
@Component({
  selector: 'app-report-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    @let s = screen();
    <section class="bo-card box">
      <span class="box__icon"><app-icon [name]="s.icon" [size]="24" /></span>
      <p class="box__eyebrow">En préparation</p>
      <h2 class="box__title">{{ s.title }}@if (section(); as sec) { · {{ sec }} }</h2>
      <p class="box__text">{{ s.text }}</p>
      <p class="box__text">Cet écran arrive dans une prochaine étape du rapport d’activité.</p>
      <a class="bo-btn bo-btn--primary" [routerLink]="back()"><app-icon name="back" [size]="16" /> Retour au tableau de bord du rapport</a>
    </section>
  `,
  styles: `
    :host { display: block; }
    .box { display: flex; flex-direction: column; align-items: center; gap: 10px; max-width: 640px; margin: 24px auto; padding: 48px 32px; text-align: center; }
    .box__icon { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 14px; background: var(--limtic-green-soft); color: var(--limtic-green-ink); }
    .box__eyebrow { margin: 6px 0 0; color: var(--bo-amber); font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
    .box__title { margin: 0; font-size: 20px; font-weight: 700; }
    .box__text { max-width: 48ch; margin: 0; color: var(--limtic-text-muted); font-size: 14px; line-height: 1.55; }
    .box .bo-btn { margin-top: 12px; }
  `,
})
export class ReportPlaceholder {
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });

  protected readonly screen = computed(() => SCREENS[this.route.snapshot.data['screen'] as string] ?? SCREENS['formulaires']);
  protected readonly section = computed(() => {
    const code = this.params().get('code') as SectionCode | null;
    const def = code ? SECTION_BY_CODE.get(code) : null;
    return def ? `${def.code} ${def.nom}` : null;
  });
  protected readonly back = computed(() => {
    const y = this.params().get('annee');
    return y ? ['/admin/rapport', y] : ['/admin/rapport'];
  });
}
