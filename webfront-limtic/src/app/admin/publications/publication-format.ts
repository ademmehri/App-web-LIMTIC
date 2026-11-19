import { KIND_LABEL, PublicationKind } from '../../models/publication-draft.model';
import { PublicationResponse } from '../../models/publication.model';

/** Type de la publication (détails de l'assistant, sinon champ `type` de la recherche). */
export function kindOf(p: PublicationResponse): PublicationKind | null {
  const t = p.details?.type ?? p.type;
  return t && t in KIND_LABEL ? (t as PublicationKind) : null;
}

export function kindLabel(p: PublicationResponse): string {
  const k = kindOf(p);
  return k ? KIND_LABEL[k] : 'Type non renseigné';
}

/** Support : revue, conférence, ouvrage ou institution. */
export function venueOf(p: PublicationResponse): string {
  const d = p.details;
  return d?.journal || d?.conference || d?.ouvrage || d?.institution || p.venue || '';
}

export function authorsOf(p: PublicationResponse): string {
  const list = p.details?.auteurs;
  if (list?.length) return list.map(a => `${a.prenom} ${a.nom}`.trim()).join(', ');
  return p.auteurNomComplet || [p.comptePrenom, p.compteNom].filter(Boolean).join(' ');
}

export function depositor(p: PublicationResponse): string {
  return [p.comptePrenom, p.compteNom].filter(Boolean).join(' ');
}
