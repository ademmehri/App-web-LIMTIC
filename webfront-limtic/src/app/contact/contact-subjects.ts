import { ContactSubject } from '../models/event.model';

/** Objets du formulaire de contact (partagés par le formulaire, la boîte de réception et ContactService). */
export const SUBJECTS: { value: ContactSubject; label: string }[] = [
  { value: 'these', label: 'Thèse de doctorat' },
  { value: 'mastere', label: 'Mastère de recherche' },
  { value: 'stage', label: 'Stage' },
  { value: 'collaboration', label: 'Collaboration scientifique' },
  { value: 'presse', label: 'Presse' },
  { value: 'donnees-personnelles', label: 'Données personnelles' },
  { value: 'autre', label: 'Autre' },
];
