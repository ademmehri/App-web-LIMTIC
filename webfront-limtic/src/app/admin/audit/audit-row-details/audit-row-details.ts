import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { AuditEntry } from '../../../models/audit.model';
import { AUDIT_ENTITIES, AUDIT_ORIGINS, AUDIT_ROLES, formatExact } from '../audit-labels';

interface Pair {
  label: string;
  value: string;
  mono?: boolean;
  wide?: boolean;
}

/**
 * Détails d'une ligne du journal, en paires « libellé : valeur » sur trois colonnes.
 * Adresse IP et navigateur : seulement si `sensitive` (administrateur).
 */
@Component({
  selector: 'app-audit-row-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="pairs">
      @for (p of pairs(); track p.label) {
        <div class="pair" [class.pair--wide]="p.wide">
          <dt>{{ p.label }}</dt>
          <dd [class.mono]="p.mono">{{ p.value }}</dd>
        </div>
      }
    </dl>
  `,
  styleUrl: './audit-row-details.css',
})
export class AuditRowDetails {
  readonly entry = input.required<AuditEntry>();
  readonly sensitive = input(false);

  protected readonly pairs = computed<Pair[]>(() => {
    const e = this.entry();
    const list: Pair[] = [
      { label: 'Identifiant de l’événement', value: e.uid ?? String(e.id), mono: true },
      { label: 'Élément', value: e.libelle },
      { label: 'Identifiant de l’élément', value: e.entiteId != null ? String(e.entiteId) : e.action === 'SUPPRESSION' ? 'Élément supprimé' : '—', mono: e.entiteId != null },
      { label: 'Type d’élément', value: AUDIT_ENTITIES[e.entite]?.label ?? e.entite },
      { label: 'Utilisateur', value: e.email ? `${e.auteur} · ${e.email}` : e.auteur },
      { label: 'Rôle', value: e.role ? AUDIT_ROLES[e.role] : '—' },
      { label: 'Date exacte', value: formatExact(e.date) },
      { label: 'Origine', value: e.origine ? AUDIT_ORIGINS[e.origine] : '—' },
    ];
    if (e.fichier) list.push({ label: 'Fichier importé', value: e.fichier, mono: true });
    if (e.lignes != null) list.push({ label: 'Lignes traitées', value: String(e.lignes) });
    if (this.sensitive()) {
      list.push(
        { label: 'Navigateur et système', value: [e.navigateur, e.systeme].filter(Boolean).join(' · ') || '—' },
        { label: 'Adresse IP', value: e.ip || '—', mono: !!e.ip },
      );
    }
    if (e.motif) list.push({ label: 'Motif', value: e.motif, wide: true });
    return list;
  });
}
