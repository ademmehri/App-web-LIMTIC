export interface DashboardRechercheur {
  totalPublications: number;
  publiees: number;
  enAttente: number;
  rejetees: number;
  totalCitations: number;
  indexH: number;
  totalCollaborateurs: number;
  totalInstitutions: number;
  totalPays: number;
  totalTelechargements: number;
  telechargementsMoisCourant: number;
  tauxCitation: number;
  publicationsParDomaine: { domaine: string; count: number }[];
  activiteHebdo: { jour: string; count: number }[];
}