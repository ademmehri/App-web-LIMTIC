/**
 * Configuration des tests de bout en bout (ng serve --configuration e2e, Playwright).
 * Vrai back Spring Boot (useMocks: false) ; seuls les drapeaux dont l'endpoint existe sont activés.
 * Restent à false : searchApi (format de /api/search différent), exportApi, doiApi, projectsApi,
 * newsApi (endpoints absents côté back).
 */
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8080/api',
  searchApi: false,
  exportApi: false,
  doiApi: false,
  projectsApi: false,
  newsApi: false,
  reportApi: true,
  reportPreviewPdf: true,
  googleClientId: '',
  membersApi: true,
  eventsApi: true,
  contactApi: true,
  documentsMetadataApi: true,
  documentsReprocessApi: true,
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
  captcha: {
    provider: 'altcha' as 'altcha' | 'recaptcha' | 'hcaptcha' | 'dev',
    challengeUrl: 'http://localhost:8080/api/captcha/challenge',
    siteKey: '',
  },
};
