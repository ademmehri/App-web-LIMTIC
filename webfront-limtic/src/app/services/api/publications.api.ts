import { environment } from '../../../environments/environment';
import { AxisPublication } from '../../models/axis.model';
import { PublicationResponse } from '../../models/publication.model';
import { PublicationAuthor, PublicationRanking, PublicationType } from '../../models/researcher.model';
import { splitName } from '../../publications/author-match';
import { axisSlug } from './members.api';

/** Type de l'API → type des pages publiques (un rapport technique s'affiche « Rapport »). */
export function publicType(t: PublicationResponse['type']): PublicationType {
  switch (t) {
    case 'REVUE': case 'CONFERENCE_INTERNATIONALE': case 'CONFERENCE_NATIONALE': case 'CHAPITRE': case 'OUVRAGE':
      return t;
    default:
      return 'RAPPORT';
  }
}

/** Auteurs dans l'ordre de signature ; seuls les chercheurs du LIMTIC ont un lien vers leur page. */
export function authorsOf(p: PublicationResponse): PublicationAuthor[] {
  const list = p.details?.auteurs ?? [];
  if (list.length) {
    return list.map(a => ({
      prenom: a.prenom, nom: a.nom, photoUrl: a.photoUrl ?? null,
      slug: a.interne && a.chercheurId != null && a.ref ? a.ref : null,
    }));
  }
  const { prenom, nom } = splitName(p.auteurNomComplet ?? '');
  return [{ prenom, nom, slug: null, photoUrl: null }];
}

function rankingOf(p: PublicationResponse): PublicationRanking | null {
  const c = p.classement;
  if (!c) return null;
  if (c.systeme === 'SJR' && ['Q1', 'Q2', 'Q3', 'Q4'].includes(c.niveau)) return { systeme: 'SJR', niveau: c.niveau as 'Q1' };
  if (c.systeme === 'CORE' && ['A*', 'A', 'B', 'C'].includes(c.niveau)) return { systeme: 'CORE', niveau: c.niveau as 'A' };
  return null;
}

/** Publication de l'API → carte des pages chercheur, doctorant et axe (onglet type Google Scholar). */
export function toResearcherPublication(p: PublicationResponse): AxisPublication {
  return {
    id: p.id,
    titre: p.titre,
    type: publicType(p.type),
    venue: p.venue ?? null,
    date: p.details?.dateDebut || String(p.anneePublication),
    classement: rankingOf(p),
    auteurs: authorsOf(p),
    doi: p.doi || null,
    pdfUrl: p.pdfPublic ? `${environment.apiUrl}/publications/${p.id}/pdf` : null,
    motsCles: p.motsCles ?? [],
    axes: (p.axes ?? []).map(a => ({ slug: axisSlug(a), nom: a.nom })),
    resume: p.resume || null,
    sousTheme: null,
    imageUrl: null,
  };
}
