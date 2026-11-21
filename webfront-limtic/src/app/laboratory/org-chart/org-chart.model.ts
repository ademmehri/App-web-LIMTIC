import { AxisSummary } from '../../models/axis.model';
import { LabDirector } from '../../models/director.model';
import { ResearcherSummary } from '../../models/researcher.model';
import { Doctorant } from '../../models/student.model';
import { gradeLabel } from '../../researchers/researcher-labels';

export interface OrgPerson {
  key: string;
  prenom: string;
  nom: string;
  photoUrl: string | null;
  role: string;
  /** Page publique (chercheur ou doctorant), `null` sans page. */
  link: string[] | null;
}

export interface OrgGroup {
  slug: string;
  nom: string;
  leads: OrgPerson[];
  members: OrgPerson[];
  doctorants: OrgPerson[];
}

export interface OrgData {
  director: OrgPerson | null;
  groups: OrgGroup[];
}

const byName = (a: OrgPerson, b: OrgPerson) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr');

/**
 * Organigramme construit à partir des données existantes : direction, responsables et membres
 * actifs de chaque axe, doctorants en cours rattachés à l'axe. Rien n'est ajouté ni supposé.
 */
export function buildOrg(director: LabDirector | null, axes: AxisSummary[], researchers: ResearcherSummary[], doctorants: Doctorant[]): OrgData {
  const bySlug = new Map(researchers.map(r => [r.slug, r]));
  const dir: OrgPerson | null = director ? {
    key: `r-${director.chercheur.slug}`, prenom: director.chercheur.prenom, nom: director.chercheur.nom,
    photoUrl: director.portraitUrl ?? director.chercheur.photoUrl, role: director.fonction, link: ['/chercheurs', director.chercheur.slug],
  } : null;
  const groups = axes.map(a => {
    const leadSlugs = new Set(a.responsables.map(l => l.slug));
    const leads = a.responsables.map(l => ({
      key: `r-${l.slug}`, prenom: l.prenom, nom: l.nom, photoUrl: l.photoUrl ?? bySlug.get(l.slug)?.photoUrl ?? null,
      role: `Responsable · ${gradeLabel(l.grade)}`, link: ['/chercheurs', l.slug],
    }));
    const members = researchers
      .filter(r => r.statut === 'ACTIF' && r.axes.some(x => x.slug === a.slug) && !leadSlugs.has(r.slug) && r.slug !== director?.chercheur.slug)
      .map(r => ({ key: `r-${r.slug}`, prenom: r.prenom, nom: r.nom, photoUrl: r.photoUrl, role: gradeLabel(r.grade), link: ['/chercheurs', r.slug] }))
      .sort(byName);
    const docs = doctorants
      .filter(d => d.statut === 'EN_COURS' && d.axe?.slug === a.slug)
      .map(d => ({ key: `d-${d.slug}`, prenom: d.prenom, nom: d.nom, photoUrl: d.photoUrl, role: `Doctorant · ${d.anneeThese}e année`, link: ['/laboratoire/doctorants', d.slug] }))
      .sort(byName);
    return { slug: a.slug, nom: a.nom, leads, members, doctorants: docs };
  });
  return { director: dir, groups };
}
