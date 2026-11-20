/**
 * JEU DE DONNÉES FICTIF — développement uniquement.
 * Chargé seulement si `environment.useMocks` est vrai (environment.development.ts).
 * Journal d'audit, en attendant GET /api/admin/audit, /{id}, /export et /utilisateurs.
 * Aucune donnée réelle : noms inventés, CIN fictifs, adresses IP des plages de documentation (RFC 5737).
 */
import { toCsv } from '../admin/ui/csv';
import {
  AuditAction, AuditDetail, AuditEntity, AuditEntry, AuditOrigin, AuditPage, AuditQuery, AuditRole, AuditUser, AuditValue,
} from '../models/audit.model';
import { AXES, PEOPLE } from './researchers.mock';

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)];

const hex = (r: () => number, n: number) => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join('');
const uuid = (r: () => number) => `${hex(r, 8)}-${hex(r, 4)}-4${hex(r, 3)}-${pick(r, ['8', '9', 'a', 'b'])}${hex(r, 3)}-${hex(r, 12)}`;

const person = (i: number) => PEOPLE[i % PEOPLE.length];
const mail = (prenom: string, nom: string) =>
  `${prenom[0]}.${nom}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, '').toLowerCase() + '@exemple.tn';

const USERS: AuditUser[] = [
  { email: 'administration@exemple.tn', nom: 'Salma Riahi', role: 'ADMIN' },
  { email: mail(person(0).prenom, person(0).nom), nom: `${person(0).prenom} ${person(0).nom}`, role: 'DIRECTEUR' },
  ...[2, 3, 5, 6, 7].map(i => ({ email: mail(person(i).prenom, person(i).nom), nom: `${person(i).prenom} ${person(i).nom}`, role: 'CHERCHEUR' as AuditRole })),
];
const SYSTEM: AuditUser = { email: '', nom: 'Système', role: 'SYSTEME' };

const STUDENTS = ['Meriem Toumi', 'Aymen Brahmi', 'Rania Jebali', 'Omar Feki', 'Sarra Mabrouk', 'Hamza Ouertani', 'Nour Ben Youssef', 'Achraf Dridi'];
const CADRES = ['Hela Sassi', 'Kais Lahmar', 'Imen Belhaj'];
const PUBLICATIONS = [
  'Explainable graph neural networks for clinical triage',
  'Federated learning under heterogeneous data',
  'Étude comparative des méthodes de segmentation d’images satellites',
  'Ontology-driven integration of open government data',
  'Détection d’anomalies dans les journaux réseau par auto-encodeurs',
  'A benchmark for Arabic named entity recognition',
];
const EVENTS = ['Séminaire : apprentissage fédéré et confidentialité', 'Journée doctorale 2026', 'Atelier : reproductibilité des expériences', 'Soutenance de thèse : Meriem Toumi'];
const PROJECTS = ['Plateforme de données de santé', 'Cartographie des compétences numériques', 'Vision par ordinateur pour l’agriculture'];
const MOTIFS = ['Doublon d’une fiche existante', 'Le PDF ne correspond pas à la publication déclarée', 'Informations incomplètes : affiliation manquante', 'Fiche créée par erreur'];
const BROWSERS = [['Firefox 132', 'Windows 11'], ['Chrome 131', 'macOS 15'], ['Edge 131', 'Windows 11'], ['Chrome 131', 'Ubuntu 24.04'], ['Safari 18', 'iPadOS 18']] as const;
const IPS = ['192.0.2.', '198.51.100.', '203.0.113.'];

function target(r: () => number, entity: AuditEntity): [string, number] {
  const id = 1 + Math.floor(r() * 40);
  switch (entity) {
    case 'DOCTORANT': case 'MASTERIEN': return [pick(r, STUDENTS), id];
    case 'CADRE': return [pick(r, CADRES), id];
    case 'CHERCHEUR': { const p = pick(r, PEOPLE); return [`${p.prenom} ${p.nom}`, id]; }
    case 'PUBLICATION': return [pick(r, PUBLICATIONS), id];
    case 'EVENEMENT': return [pick(r, EVENTS), id];
    case 'PROJET': return [pick(r, PROJECTS), id];
    case 'AXE': return [pick(r, Object.values(AXES)).nom, id];
    case 'COMPTE': { const u = pick(r, USERS); return [u.email, id]; }
    case 'RAPPORT': return ['Rapport d’activité 2025', id];
    case 'PARAMETRES': return ['Coordonnées du laboratoire', 1];
    default: return ['Annonce', id];
  }
}

const PLAN: [AuditAction, AuditEntity[], number][] = [
  ['MODIFICATION', ['DOCTORANT', 'PUBLICATION', 'EVENEMENT', 'CHERCHEUR', 'MASTERIEN', 'CADRE', 'PROJET'], 30],
  ['CREATION', ['PUBLICATION', 'DOCTORANT', 'EVENEMENT', 'MASTERIEN', 'PROJET', 'COMPTE'], 22],
  ['CONNEXION', ['COMPTE'], 16],
  ['VALIDATION', ['PUBLICATION', 'EVENEMENT', 'DOCTORANT'], 10],
  ['REJET', ['PUBLICATION', 'EVENEMENT'], 5],
  ['SUPPRESSION', ['PUBLICATION', 'EVENEMENT', 'CADRE', 'COMPTE'], 5],
  ['EXPORT', ['DOCTORANT', 'CHERCHEUR', 'PUBLICATION'], 5],
  ['TELECHARGEMENT', ['PUBLICATION', 'RAPPORT'], 3],
  ['IMPORT', ['DOCTORANT', 'MASTERIEN', 'PUBLICATION'], 2],
  ['RAPPORT', ['RAPPORT'], 2],
];
const WEIGHT = PLAN.reduce((n, p) => n + p[2], 0);

function generate(count: number): AuditEntry[] {
  const r = rng(2026);
  const out: AuditEntry[] = [];
  let hours = 0.6;
  for (let i = 0; i < count; i++) {
    let w = r() * WEIGHT;
    const [action, entities] = PLAN.find(p => (w -= p[2]) < 0) ?? PLAN[0];
    const entity = pick(r, entities);
    const system = (action === 'SUPPRESSION' || action === 'RAPPORT') && r() < 0.3;
    const user = system ? SYSTEM : action === 'VALIDATION' || action === 'REJET' ? USERS[r() < 0.7 ? 0 : 1] : pick(r, USERS);
    const [libelle, id] = action === 'CONNEXION' ? [user.email || 'compte système', 0] : target(r, entity);
    const origine: AuditOrigin = system ? 'SYSTEME' : action === 'IMPORT' ? 'IMPORT' : 'BACK_OFFICE';
    const [navigateur, systeme] = pick(r, BROWSERS);
    out.push({
      id: 4000 - i,
      uid: uuid(r),
      action,
      entite: entity,
      libelle: action === 'IMPORT' ? `Import de ${entity === 'PUBLICATION' ? 'publications' : entity === 'DOCTORANT' ? 'doctorants' : 'mastériens'}` : libelle,
      entiteId: action === 'SUPPRESSION' || action === 'IMPORT' || action === 'CONNEXION' ? null : id,
      auteur: user.nom,
      email: user.email || null,
      role: user.role,
      origine,
      date: new Date(Date.now() - hours * 3_600_000).toISOString(),
      motif: action === 'REJET' || (action === 'SUPPRESSION' && !system) ? pick(r, MOTIFS) : system ? 'Tâche planifiée' : null,
      fichier: action === 'IMPORT' ? pick(r, ['doctorants-2025.csv', 'inscriptions-octobre.xlsx', 'publications-hal.csv']) : null,
      lignes: action === 'IMPORT' ? 12 + Math.floor(r() * 40) : null,
      ip: system ? null : `${pick(r, IPS)}${10 + Math.floor(r() * 200)}`,
      navigateur: system ? null : navigateur,
      systeme: system ? null : systeme,
    });
    hours += 0.4 + r() * (i < 20 ? 3 : 14);
  }
  return out;
}

const AUDIT: AuditEntry[] = generate(140);

let nextId = 5000;

/** Ajoute une entrée (validation d'une proposition, import…). */
export function pushAudit(e: Pick<AuditEntry, 'action' | 'entite' | 'libelle'> & Partial<AuditEntry>): void {
  const r = rng(nextId);
  AUDIT.unshift({
    id: nextId++, uid: uuid(r), auteur: USERS[0].nom, email: USERS[0].email, role: 'ADMIN', origine: 'BACK_OFFICE',
    date: new Date().toISOString(), entiteId: null, ip: '192.0.2.24', navigateur: 'Firefox 132', systeme: 'Windows 11', ...e,
  });
}

const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit' });

function filter(q: Partial<AuditQuery>): AuditEntry[] {
  const terms = norm(q.q).split(/\s+/).filter(Boolean);
  const list = AUDIT.filter(e => {
    const day = DAY.format(new Date(e.date));
    const t = Date.parse(e.date);
    return (!q.action || e.action === q.action || (q.action === 'EXPORT' && e.action === 'TELECHARGEMENT'))
      && (!q.type || e.entite === q.type)
      && (!q.utilisateur || e.email === q.utilisateur || (q.utilisateur === 'systeme' && e.role === 'SYSTEME'))
      && (!q.role || e.role === q.role)
      && (!q.element || `${e.entite}:${e.entiteId}` === q.element || `${e.entite}:${e.libelle}` === q.element)
      && (!q.du || (q.du.length > 10 ? t >= Date.parse(q.du) : day >= q.du))
      && (!q.au || day <= q.au)
      && (!terms.length || terms.every(t => norm(`${e.auteur} ${e.email} ${e.libelle}`).includes(t)));
  });
  return q.tri === 'date' ? list.reverse() : list;
}

export function mockAuditRecent(limit: number): AuditEntry[] {
  return AUDIT.slice(0, limit);
}

export function mockAuditPage(q: Partial<AuditQuery>): AuditPage {
  const page = q.page ?? 0;
  const taille = q.taille ?? 25;
  const list = filter(q);
  return { items: list.slice(page * taille, (page + 1) * taille), total: list.length, page, taille };
}

export function mockAuditUsers(): AuditUser[] {
  return [...USERS, { ...SYSTEM, email: 'systeme' }];
}

export function mockAuditExport(q: Partial<AuditQuery>): Blob {
  return toCsv(
    ['Date', 'Action', 'Utilisateur', 'E-mail', 'Rôle', 'Type', 'Élément', 'Origine', 'Identifiant'],
    filter(q).map(e => [e.date, e.action, e.auteur, e.email, e.role, e.entite, e.libelle, e.origine, e.uid]),
  );
}

// ── Détail d'une modification ──────────────────────────────────────

const file = (nom: string, taille: number): AuditValue => ({ nom, taille });

function versions(e: AuditEntry, r: () => number): [Record<string, AuditValue>, Record<string, AuditValue>] {
  const [prenom, ...rest] = e.libelle.split(' ');
  const nom = rest.join(' ');
  switch (e.entite) {
    case 'DOCTORANT':
    case 'MASTERIEN': {
      const base: Record<string, AuditValue> = {
        prenom, nom, email: mail(prenom, nom), cin: '•••• 0412',
        sujet: 'Apprentissage fédéré pour l’analyse de données médicales réparties entre plusieurs hôpitaux, avec garantie de confidentialité différentielle.',
        directeurs: [`${person(0).prenom} ${person(0).nom}`],
        coEncadrants: [],
        dateInscription: '2023-10-12', anneeThese: 2,
        axe: AXES.data.nom, etablissement: 'ISI, Université de Tunis El Manar',
        manuscrit: file('manuscrit-v1.pdf', 2_340_000), photo: file('photo.jpg', 184_000),
      };
      return [base, {
        ...base,
        email: `${prenom}.${nom}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, '').toLowerCase() + '@etudiant.exemple.tn',
        cin: '•••• 0418',
        sujet: 'Apprentissage fédéré pour l’analyse de données médicales hétérogènes réparties entre plusieurs hôpitaux, avec garantie de confidentialité différentielle et robustesse aux clients malveillants.',
        coEncadrants: [`${person(2).prenom} ${person(2).nom}`],
        anneeThese: 3,
        manuscrit: file('manuscrit-v2.pdf', 2_910_000),
      }];
    }
    case 'PUBLICATION': {
      const base: Record<string, AuditValue> = {
        titre: e.libelle, type: 'REVUE', annee: 2025, venue: 'Journal of Biomedical Informatics', doi: '10.1000/exemple.2025.014',
        auteurs: [`${person(0).prenom} ${person(0).nom}`, 'Meriem Toumi'],
        resume: 'Nous proposons une méthode d’explication des prédictions fondée sur les graphes. Les expériences menées sur deux jeux de données cliniques montrent une amélioration de la précision. Le code est disponible en accès libre.',
        motsCles: ['graphes', 'explicabilité', 'santé'],
        pdf: file('article-preprint.pdf', 1_120_000),
      };
      return [base, {
        ...base,
        venue: r() < 0.5 ? base['venue'] : 'Artificial Intelligence in Medicine',
        auteurs: [...(base['auteurs'] as string[]), `${person(3).prenom} ${person(3).nom}`],
        resume: 'Nous proposons une méthode d’explication des prédictions fondée sur les réseaux de neurones sur graphes. Les expériences menées sur trois jeux de données cliniques montrent une amélioration nette de la précision et de la confiance des praticiens. Le code est disponible en accès libre.',
        motsCles: ['graphes', 'explicabilité', 'triage clinique'],
        pdf: file('article-version-editeur.pdf', 1_480_000),
      }];
    }
    case 'EVENEMENT': {
      const base: Record<string, AuditValue> = {
        titre: e.libelle, type: 'SEMINAIRE', dateDebut: '2026-12-03', heureDebut: '14:00', lieu: 'Salle de réunion LIMTIC',
        intervenants: [`${person(2).prenom} ${person(2).nom}`],
        description: 'Présentation des travaux récents de l’équipe, suivie d’une discussion ouverte avec les doctorants.',
      };
      return [base, { ...base, dateDebut: '2026-12-10', heureDebut: '10:00', lieu: 'Amphithéâtre A, ISI', affiche: file('affiche-seminaire.png', 640_000) }];
    }
    case 'CHERCHEUR': {
      const base: Record<string, AuditValue> = {
        prenom, nom, email: mail(prenom, nom), grade: 'MA', etablissement: 'ISI, Université de Tunis El Manar', bureau: 'B-209',
        axes: [AXES.ia.nom], biographie: 'Maître assistante, elle travaille sur l’apprentissage automatique.',
      };
      return [base, { ...base, grade: 'MC', bureau: 'B-214', axes: [AXES.ia.nom, AXES.data.nom], biographie: 'Maître de conférences, elle travaille sur l’apprentissage automatique explicable et ses applications en santé.' }];
    }
    default: {
      const base: Record<string, AuditValue> = { titre: e.libelle, prenom, nom, grade: 'Ingénieur des travaux', description: 'Fiche initiale.' };
      return [base, { ...base, grade: 'Ingénieur principal', description: 'Fiche mise à jour après la commission de novembre.' }];
    }
  }
}

export function mockAuditDetail(id: number): AuditDetail {
  const e = AUDIT.find(x => x.id === id);
  if (!e) throw new Error('404');
  const r = rng(id);
  if (e.action !== 'MODIFICATION') return { ...e, dateAvant: null, avant: null, apres: null };
  const [avant, apres] = versions(e, r);
  const dateAvant = new Date(new Date(e.date).getTime() - (1 + Math.floor(r() * 20)) * 86_400_000 - 3_600_000 * r()).toISOString();
  return { ...e, dateAvant, avant, apres };
}
