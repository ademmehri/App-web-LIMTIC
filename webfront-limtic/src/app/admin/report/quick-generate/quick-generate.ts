import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icon, IconName } from '../../../shared/icon/icon';
import { ReportVersion } from '../../../models/report.model';
import { dateTime, num } from '../report-format';

interface GenCard { key: string; icon: IconName; title: string; text: string }

const STAFF_CARDS: GenCard[] = [
  { key: 'docx', icon: 'file', title: 'Rapport complet (Word)', text: 'Document modifiable, au format attendu par la DGRS.' },
  { key: 'pdf', icon: 'printer', title: 'Rapport (PDF)', text: 'Version figée, prête à transmettre ou à imprimer.' },
  { key: 'xlsx', icon: 'table', title: 'Tableaux (Excel)', text: 'Les tableaux des 18 rubriques et le récapitulatif.' },
  { key: 'fiche', icon: 'user', title: 'Ma fiche d’activité', text: 'Votre contribution personnelle, sans données sensibles (CIN).' },
];

/** « Génération rapide » : quatre documents et les indicateurs des versions déjà générées. */
@Component({
  selector: 'app-quick-generate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  templateUrl: './quick-generate.html',
  styleUrl: './quick-generate.css',
})
export class QuickGenerate {
  readonly year = input.required<number>();
  readonly versions = input<ReportVersion[] | null>(null);
  readonly error = input(false);
  readonly staff = input(false);
  /** Campagne clôturée : la génération produit la version finale. */
  readonly closed = input(false);

  protected readonly cards = computed(() => (this.staff() ? STAFF_CARDS : STAFF_CARDS.filter(c => c.key === 'fiche')));

  protected readonly stats = computed(() => {
    const v = this.versions();
    if (this.error() || v === null) {
      const na = this.error() ? null : undefined;
      return [
        { label: 'Versions générées', value: na, hint: '' },
        { label: 'Téléchargements', value: na, hint: '' },
        { label: 'Dernière génération', value: na, hint: '' },
        { label: 'Version finale', value: na, hint: '' },
      ];
    }
    const last = [...v].sort((a, b) => b.date.localeCompare(a.date))[0];
    const final = v.find(x => x.nature === 'FINALE' && x.etat === 'PRETE');
    return [
      { label: 'Versions générées', value: num(v.length), hint: 'Pour cette campagne' },
      { label: 'Téléchargements', value: num(v.reduce((n, x) => n + x.telechargements, 0)), hint: 'Tous formats confondus' },
      { label: 'Dernière génération', value: last ? dateTime(last.date) : 'Aucune', hint: last ? `Par ${last.auteur}` : '' },
      { label: 'Version finale', value: final ? 'Prête' : 'Non générée', hint: final ? dateTime(final.date) : 'Après la clôture de la campagne' },
    ];
  });
}
