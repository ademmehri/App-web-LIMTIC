import { DocumentDto } from '../../models/document.model';
import { MenuItem } from './document-menu/document-menu';
import { isProcessing } from './document-format';

export type DocumentActionKey = 'review' | 'download' | 'visibility' | 'attach' | 'history' | 'retire' | 'republish' | 'delete';

const REPUBLISH_BLOCKED = 'Le serveur ne publie que les documents à vérifier (voir docs/backend-todo.md).';

/** Entrées du menu « ⋯ » selon l'état du document et l'écran. */
export function menuItemsFor(d: DocumentDto, where: 'list' | 'review'): MenuItem[] {
  const items: MenuItem[] = [];
  if (where === 'review') items.push({ key: 'download', label: 'Télécharger le PDF', icon: 'download' });
  items.push({ key: 'visibility', label: 'Changer la visibilité', icon: 'eye' });
  if (where === 'list') {
    items.push({ key: 'attach', label: 'Rattacher à une publication', icon: 'link' });
    items.push({ key: 'history', label: 'Historique', icon: 'history' });
  } else {
    items.push({ key: 'history', label: 'Historique', icon: 'history' });
  }
  if (d.statut === 'RETIRE') {
    items.push({ key: 'republish', label: 'Republier', icon: 'undo', separated: true, disabledReason: REPUBLISH_BLOCKED });
  } else if (!isProcessing(d)) {
    items.push({ key: 'retire', label: 'Retirer', icon: 'archive', danger: true, separated: true });
  }
  return items;
}
