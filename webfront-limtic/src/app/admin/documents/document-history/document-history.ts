import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { DocumentHistorique, DocumentVisibilite } from '../../../models/document.model';
import { Icon, IconName } from '../../../shared/icon/icon';
import { VISIBILITY_META, formatDate, formatDateTime } from '../document-format';

type Tone = 'neutral' | 'teal' | 'amber' | 'green' | 'red';

const STEPS: Record<string, { label: string; icon: IconName; tone: Tone }> = {
  TELEVERSE: { label: 'Fichier téléversé et contrôlé', icon: 'upload', tone: 'neutral' },
  EN_TRAITEMENT: { label: 'Extraction démarrée', icon: 'refresh', tone: 'teal' },
  A_VERIFIER: { label: 'Extraction terminée, prêt à vérifier', icon: 'check', tone: 'amber' },
  PUBLIE: { label: 'Publié', icon: 'globe', tone: 'green' },
  ECHEC: { label: 'Échec de l’extraction', icon: 'alert', tone: 'red' },
  RETIRE: { label: 'Retiré', icon: 'archive', tone: 'neutral' },
  VISIBILITE_MODIFIEE: { label: 'Visibilité modifiée', icon: 'eye', tone: 'neutral' },
  PUBLICATION_RATTACHEE: { label: 'Rattaché à une publication', icon: 'link', tone: 'neutral' },
  PUBLICATION_DETACHEE: { label: 'Détaché de sa publication', icon: 'link', tone: 'neutral' },
};

const visibility = (raw: string) => VISIBILITY_META[raw.trim() as DocumentVisibilite]?.label ?? raw.trim();

/** Rend lisibles les détails techniques enregistrés par le back. */
function describe(step: DocumentHistorique): string | null {
  const d = step.details?.trim();
  if (!d) return null;
  if (step.etape === 'VISIBILITE_MODIFIEE') {
    const m = /Ancienne visibilité : (\w+) \| Nouvelle visibilité : (\w+) \| Fin embargo : (.+)$/.exec(d);
    if (m) {
      const embargo = m[3].trim() !== 'null' ? `, caché jusqu’au ${formatDate(m[3].trim())}` : '';
      return `${visibility(m[1])} → ${visibility(m[2])}${embargo}`;
    }
  }
  if (step.etape === 'TELEVERSE') {
    const sha = /SHA-256 : ([a-f0-9]{64})/i.exec(d)?.[1];
    return sha ? `Empreinte SHA-256 ${sha.slice(0, 10)}…${sha.slice(-6)}` : d;
  }
  if (step.etape === 'ECHEC') return d.replace(/^Erreur pendant le traitement\s*:\s*/i, '');
  if (step.etape === 'PUBLICATION_RATTACHEE' || step.etape === 'PUBLICATION_DETACHEE') return d.replace(/^Document /, '').replace(/\.$/, '');
  if (step.etape === 'EN_TRAITEMENT' || step.etape === 'A_VERIFIER' || step.etape === 'PUBLIE' || step.etape === 'RETIRE') return null;
  return d;
}

/** Historique du document : étapes de traitement, publications, retraits. */
@Component({
  selector: 'app-document-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './document-history.html',
  styleUrl: './document-history.css',
})
export class DocumentHistory {
  /** `null` : chargement. */
  readonly entries = input<DocumentHistorique[] | null>(null);
  readonly error = input(false);

  readonly retry = output<void>();

  protected readonly items = computed(() =>
    [...(this.entries() ?? [])]
      .sort((a, b) => b.dateEtape.localeCompare(a.dateEtape) || b.id - a.id)
      .map(e => ({
        id: e.id,
        ...(STEPS[e.etape] ?? { label: e.etape.replace(/_/g, ' ').toLowerCase(), icon: 'clock' as IconName, tone: 'neutral' as Tone }),
        details: describe(e),
        date: formatDateTime(e.dateEtape),
        iso: e.dateEtape,
      })));
}
