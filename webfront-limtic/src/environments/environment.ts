/**
 * Configuration d'environnement.
 * `apiUrl` est la racine de l'API Spring Boot (sans slash final).
 * Pour la production, remplacer cette valeur (ou ajouter un fichier
 * environment.prod.ts + fileReplacements dans angular.json).
 * `useMocks` reste toujours à `false` ici : les données fictives ne sont
 * activables que dans environment.development.ts.
 */
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8080/api',
  /** true dès que le back expose GET /api/search et /api/search/suggest. */
  searchApi: false,
  /** true dès que le back expose GET /api/publications/export?format=bibtex|csv. */
  exportApi: false,
  /** true dès que le back expose GET /api/publications/doi?valeur= (pré-remplissage de l'assistant). */
  doiApi: false,
  /**
   * true dès que le back expose GET /api/projets, /api/projets/{slug}, /api/projets/stats et
   * /api/admin/projets (docs/backend-todo.md, B-4). Sinon : /api/moderateur/projects, filtré côté navigateur.
   */
  projectsApi: false,
  /**
   * true dès que le back expose /api/actualites et /api/admin/actualites (docs/backend-todo.md, B-5).
   * Sinon : /api/moderateur/news, filtré côté navigateur (slug et chapeau calculés, champs absents masqués).
   */
  newsApi: false,
  /**
   * true dès que le back expose /api/report/… (docs/backend-todo.md, Y-17). Sinon le tableau de bord du
   * rapport n'affiche que le récapitulatif provisoire, calculé dans le navigateur.
   */
  reportApi: false,
  /** true dès que le back produit l'aperçu PDF du rapport (GET /api/report/{year}/preview.pdf, Y-20). Sinon : aperçu HTML paginé. */
  reportPreviewPdf: false,
  /**
   * Identifiant client OAuth de Google Identity Services (docs/google-login.md). Vide : bouton
   * « Continuer avec Google » masqué. Le back doit exposer POST /api/auth/google (docs/backend-todo.md, Y-21).
   */
  googleClientId: '',
  /**
   * API des membres (partie Iheb) : /api/public/{chercheurs,directeur,doctorants,masteriens,axes},
   * /api/admin/{doctorants,masteriens,cadres}, /api/forms/resume. Prioritaire sur `useMocks`.
   */
  membersApi: true,
  /** Événements (partie Brahim) : /api/moderateur/events. Prioritaire sur `useMocks`. */
  eventsApi: true,
  /** Contact (partie Brahim) : POST /api/contact/messages, /api/contact/admin/messages. Prioritaire sur `useMocks`. */
  contactApi: true,
  /** PUT /api/documents/{id} : correction des métadonnées extraites. */
  documentsMetadataApi: true,
  /** POST /api/documents/{id}/retraiter : nouveau traitement du document. */
  documentsReprocessApi: true,
  /** Import de données : /api/import/{type}/verification, /api/import/{type}, /api/import/taches/{id}. Prioritaire sur `useMocks`. */
  importApi: true,
  /**
   * Projets : /api/moderateur/projects (liste de l'espace membres, fiche, validation par l'administration).
   * Prioritaire sur `useMocks`.
   */
  moderatorProjectsApi: true,
  /** Actualités : /api/moderateur/news (liste, image de couverture, validation). Prioritaire sur `useMocks`. */
  moderatorNewsApi: true,
  /** Page Direction : /api/laboratoire/directeur et /api/admin/laboratoire/directeur. Prioritaire sur `membersApi` et `useMocks`. */
  directionApi: true,
  /** Journal d'audit : /api/admin/audit. Prioritaire sur `useMocks`. */
  auditApi: true,
  useMocks: false,
  /**
   * Captcha du formulaire de contact (vérifié côté serveur).
   * `altcha` : sans cookie ni service tiers, défi servi par `challengeUrl`.
   * `recaptcha` / `hcaptcha` : renseigner `siteKey`. `dev` : case à cocher, développement uniquement.
   */
  captcha: {
    provider: 'altcha' as 'altcha' | 'recaptcha' | 'hcaptcha' | 'dev',
    challengeUrl: 'http://localhost:8080/api/captcha/challenge',
    siteKey: '',
  },
};
