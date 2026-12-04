# État du frontend : tâches d'Adem (A-01 à A-14)

Audit du 27/11/2026, réalisé sur le code (routes, composants, services, mocks, guards) de toutes les branches
locales, comparé à `docs/LIMTIC_Bilan_et_nouvelles_fonctionnalites.pdf` (sections 4 à 8) et aux contrôleurs
réellement présents dans `backendweb-limtic/`. Aucun fichier de code n'a été modifié.

> **Remarque sur la source :** le PDF ne contient que 10 sections (pas de section 11 « Adem Mehri »). La liste
> A-01 à A-14 utilisée ici est celle de la demande ; les exigences détaillées viennent des sections 4 (Partie 1),
> 5 (Partie 2), 6 (Partie 3), 7 (charte) et 8 (corrections techniques).

---

## 1. Synthèse

### Avancement des 14 tâches

| Statut | Nombre | % | Tâches |
|---|---|---|---|
| Fait | 0 | 0 % | — |
| Partiel | 5 | 36 % | A-01, A-02, A-03, A-09, A-12 |
| Bloqué back (front prêt) | 7 | 50 % | A-04, A-05, A-06, A-07, A-08, A-10, A-11 |
| À faire | 2 | 14 % | A-13, A-14 |

**Lecture :** le front est écrit pour 12 tâches sur 14 (86 %), mais **aucune n'est « Fait » au sens strict**,
pour deux raisons communes :

1. **Rien n'est fusionné dans `main`.** `main` est encore le commit initial (`bff2ac4`) ; tout le travail
   (20 commits, 1 120 fichiers, ~81 700 lignes ajoutées) vit sur une pile de branches non fusionnées.
2. **La plupart des écrans tournent sur des mocks.** Les mocks sont bien isolés (import dynamique, actifs
   seulement si `useMocks: true` dans `environment.development.ts`), mais en production (`useMocks: false`) ces
   écrans affichent « Chargement impossible » / « indisponible ». Le back n'expose aujourd'hui que :
   auth, comptes, chercheurs (admin), domaines, publications, IA/chat, et `/api/moderateur/{home,news,projects}`.

### Topologie des branches

Les branches ne sont **pas indépendantes** : elles forment une **pile linéaire**, chacune contient la précédente.

```
main (bff2ac4, commit initial)
 └─ f0c3961 … feature/backoffice-v2 (16be680)          +12 commits
     └─ feature/laboratoire (5134d92)                   +1
         └─ feature/actualites (9f35e70)                +1
             └─ feature/pages-legales-404 (489f2ab)     +1
                 └─ feature/rapport-activite (835dc85)  +4
                     └─ feature/login (9bd3360)  ← HEAD, contient tout (+20 vs main)

main ─ backup/backoffice-v1 (ee0efc6)   branche de sauvegarde divergente, à ne pas fusionner
stash@{0} « accueil-version-recente » (sur main, ancien footer)  à abandonner
```

Pas de branche `dev`, pas de remote autre que `origin/main`.

### Compilation (`ng build`, configuration `production` par défaut)

Chaque branche a été compilée dans un worktree temporaire (répertoire de travail non touché).

| Branche | Résultat | Détail |
|---|---|---|
| `main` | ❌ **Échec** | 12 erreurs de budget, aucune erreur TypeScript : 5 CSS de composants > 8 kB (`gestion-home`, `gestion-news`, `gestion-projets`, `mes-publications`, `soumettre-publication`) et 7 `@import` Google Fonts Poppins inlinés > 8 kB. Bundle initial 828 kB (budget 500 kB, avertissement). |
| `backup/backoffice-v1` | ❌ Échec | Mêmes erreurs que `main` + `leaflet.css` > 8 kB. Sans importance (branche de sauvegarde). |
| `feature/backoffice-v2` | ✅ OK | 0 erreur. Avertissements : bundle initial 760 kB > 500 kB, 11 CSS de composants entre 4 et 8 kB (navbar, homepage, researcher-filters…), `leaflet` non ESM. |
| `feature/laboratoire` | ✅ OK | 0 erreur. Bundle initial 786 kB (avertissement), 10 CSS entre 4 et 8 kB. |
| `feature/actualites` | ✅ OK | 0 erreur. Bundle initial 788 kB, 9 CSS entre 4 et 8 kB. |
| `feature/pages-legales-404` | ✅ OK | 0 erreur. Bundle initial 789 kB, 9 CSS entre 4 et 8 kB. |
| `feature/rapport-activite` | ✅ OK | 0 erreur. Bundle initial 804 kB, 9 CSS entre 4 et 8 kB. |
| `feature/login` | ✅ OK | 0 erreur, 0 avertissement Angular (NG8xxx). Bundle initial 778 kB (budget 500 kB), 9 CSS entre 4 et 8 kB (navbar +3,2 kB, researcher-filters +1,6 kB, students-page +1 kB…), `leaflet` non ESM. |

**Conséquence :** la fusion de la pile dans `main` corrige d'elle-même l'échec de `main` (les composants
fautifs `gestion-news`, `gestion-projets`, `mes-publications`, `soumettre-publication` sont supprimés par la
refonte, `gestion-home` est allégé, et Poppins (Google Fonts) est remplacée par Plus Jakarta Sans auto-hébergée).

---

## 2. Tâches A-01 à A-14

Branche = première branche où l'élément apparaît (toutes les suivantes le contiennent). « Fusionné » = présent
dans `main`. **Aucun élément n'est fusionné dans `main`.**

| ID | Tâche | Statut | Preuve (routes, fichiers) | Branche | Fusionné | Ce qui manque précisément |
|---|---|---|---|---|---|---|
| A-01 | Charte graphique | **Partiel** | Jetons `--limtic-lime #7CC242`, `--limtic-green #3E9B2F`, `--limtic-teal #1F8A7A`, `--limtic-petrol #1F5F8B`, `--limtic-navy #000099`, `--limtic-bg #F3F4F6` et dégradé dans `src/styles.css` ; logos ISI/UTM dans `src/assets/partners/` via `partners-strip` et `site-footer` ; tuiles de chiffres `laboratory/key-figures`, `admin/widgets/stat-tile` ; police Plus Jakarta Sans auto-hébergée | backoffice-v2 | non | **Bandeau vertical** « Laboratoire de recherche en Informatique… » absent (aucun `writing-mode` dans le code). Logo LIMTIC = `logo-limtic.jpg` (JPG, pas de version SVG/sombre). Responsive à vérifier visuellement (pas de test automatisé). |
| A-02 | Configuration | **Partiel** | `src/environments/environment.ts` (aucune URL `localhost` hors de ce dossier) ; drapeaux `searchApi`, `exportApi`, `projectsApi`, `newsApi`, `reportApi`… ; `/dashboardRechercheur` et `/admin-dashboard` redirigent vers `/admin` protégé par `adminAreaGuard` (`admin/core/admin.guards.ts`) ; `i18n/i18n.service.ts` + `messages.ts` | backoffice-v2 | non | **Pas d'intercepteur d'erreurs global** : seul `jwt.interceptor.ts` (ajout du jeton + refresh sur 401) ; les erreurs sont gérées écran par écran. **Pas de vraie configuration de production** : `environment.ts` a `production: false`, `apiUrl` et `captcha.challengeUrl` = `http://localhost:8080`, pas de `environment.prod.ts` ni de `fileReplacements` pour la prod. **i18n embryonnaire** : 4 composants seulement l'utilisent (navbar, homepage, home-hero, partners-strip), tous les autres textes sont en dur dans les templates. `authGuard` défini mais inutilisé. |
| A-03 | Accueil | **Partiel** | `/home` → `homepage` : `home-hero`, `home-about-section`, `axis-grid`, `home-news-section`, `home-events-section` (agenda), `home-projects-section`, `partners-strip` | backoffice-v2 (+ laboratoire, actualités) | non | **Compteurs chercheurs et doctorants toujours `null`** (`services/home-data.service.ts`, `TODO backend : GET /api/public/stats`), même avec les mocks : seuls publications et projets sont comptés. **Widget agenda** prêt mais sur `/api/evenements/a-la-une` (inexistant) → masqué en prod. Bloc « À propos » vide en prod (Y-15). Section axes sur `/api/axes` (inexistant, voir A-06). |
| A-04 | Chercheurs | **Bloqué back** | `/chercheurs` (`researchers-page`, filtres axe / grade corps A-B / statut / tri dans `researcher-filters`) ; `/chercheurs/:slug` (`researcher-profile` : onglets Publications style Scholar avec tri par URL, badges, graphique par année, DOI ; Encadrements : `supervisions/` tableau, frise, stats ; Projets ; liens Scholar/ORCID/ResearchGate via `academic-links.ts`) ; export BibTeX/CSV du profil | backoffice-v2 | non | **Endpoints publics inexistants au back et absents de `backend-todo.md`** : `GET /api/chercheurs`, `/{slug}`, `/{slug}/publications`, `/encadrements`, `/projets`, `/co-auteurs`. **« Le chercheur modifie sa propre page »** : aucun écran (l'espace chercheur n'a que « Mes publications » et « Mes étudiants » ; `/admin/chercheurs` est réservé au staff). Citations : non affichées (pas de source de données). |
| A-05 | Directeur, doctorants, mastériens | **Bloqué back** | `/laboratoire/directeur` (`director-page` : en-tête, citation, mot du directeur, parcours) + édition dans Paramètres › Direction (`director-admin`, éditeur riche) ; `/laboratoire/doctorants` (`students-page` : onglets doctorants/mastériens via `?type=`, filtres, stats, tableau/cartes) ; `/laboratoire/doctorants/:slug` et `/laboratoire/masteriens/:slug` (`student-profile-page` : sujet, encadrants, frise de thèse, documents, publications) | backoffice-v2 | non | Endpoints publics absents du back **et de `backend-todo.md`** : `GET /api/laboratoire/directeur`, `PUT /api/admin/laboratoire/directeur`, `GET /api/{doctorants,masteriens}`, `/{slug}`, `/{slug}/publications`, `/{slug}/documents`. **`/laboratoire/masteriens` (liste) n'a pas de route** : l'URL tombe en 404 (la liste est sur `/laboratoire/doctorants?type=masteriens`). |
| A-06 | Axes, événements, contact | **Bloqué back** | `/axes`, `/axes/:slug` (`axis-page` : membres, publications phares, projets, actualités, galerie, sous-thèmes) ; `/evenements` (liste + calendrier + filtres + export `.ics`), `/evenements/:slug` (`event-page` : galerie, programme, intervenants, carte, statut calculé depuis les dates) ; `/contact` (`contact-form` + `captcha` ALTCHA + `location-map` Leaflet + cartes de coordonnées) | backoffice-v2 | non | **Axes** : `GET /api/axes` et `/api/axes/{slug}/…` n'existent pas (le back n'a que `/api/domaines`) → page `/axes` et section axes de l'accueil **vides en prod** ; seul l'admin passe par `AxisAdminAdapter` (I-3). **Événements** : tout le public (`/api/evenements`, `/calendrier`, `/{slug}`, `/lies`, `/a-la-une`) absent du back et de `backend-todo.md` (B-1 ne couvre que l'admin). **Contact** : `POST /api/contact`, `GET /api/captcha/challenge`, `GET /api/parametres/contact` n'existent pas au back. |
| A-07 | Publications | **Bloqué back** (front fait) | `/publications` (recherche + facettes + tri pertinence/récent/ancien/type/premier auteur/axe dans `publication-sort.ts`, regroupement par année/type/axe) ; badges de classement (`publication-result-card`, `researcher-labels.ts`) ; export BibTeX/CSV local (`publication-export.ts`) ou serveur si `exportApi` ; `/publications/:id` (`publication-detail`, `cite-dialog`) | backoffice-v2 | non | Branché sur le **vrai** `GET /api/publications` (public). Mais le back **ignore `details`** (type, quartile, CORE, auteurs, axes : A-2) → en prod, badges, filtres Type/Axe et tri par axe restent vides. Export serveur `GET /api/publications/export` absent de `backend-todo.md` (l'export local suffit pour la démo). |
| A-08 | Back-office P1 | **Bloqué back** | `/admin` (`admin-layout`, sidebar par rôle, palette Ctrl+K, notifications) ; membres : `/admin/chercheurs` (**réel**), `/admin/doctorants`, `/admin/masteriens`, `/admin/cadres`, `/admin/comptes` (**réel**) avec `data-table` + `member-form` ; publications : `/admin/publications` (**réel**), assistant `/admin/publications/nouvelle` par type (5 types) + `author-picker` (internes/externes, ordre) ; événements : `/admin/evenements` (`event-editor`, `rich-text-editor`, `gallery-manager` envoi multiple, `schedule-builder`, calendrier) ; `/admin/journal` (`audit-log-page`, diff avant/après) ; `/admin/import` (assistant 4 étapes CSV/XLSX, papaparse + xlsx) | backoffice-v2 | non | Doctorants/mastériens (I-1), cadres (I-2), détails de publication et motif de rejet (A-1, A-2), propriété (A-4), événements (B-1, B-2), audit (Y-7), import (Y-13) : **tous sur mocks**. Écrans réellement fonctionnels en prod : chercheurs, comptes (lecture + rôle/activation), publications (sans `details`), domaines. Bouton DOI masqué (`doiApi`, A-3). |
| A-09 | Formulaires F1 à F18 | **Partiel** | `/admin/rapport/:annee/formulaires[/:code]` (`report-forms-page`, `sections-nav`, `section-table`, `section-form-panel`) ; 18 rubriques déclarées dans `report/report-sections.ts` ; états `BROUILLON / SOUMIS / VALIDE / VERROUILLE / REJETE` (`models/report.model.ts`) ; rejet motivé (`validation/reject-dialog`) ; compteur 500 caractères F2 (`resume-form`, enregistrement bloqué au-delà) ; F1 (`structure-identity`), F18 (`budget-form`) ; `/admin/rapport/:annee/validation` (file, actions groupées, historique) | rapport-activite | non | **Autocomplétion absente** : les champs liés (encadrant, membre…) sont des `<select>` ou du texte libre, pas de saisie assistée. Tout est sur mocks (`reportApi: false`, Y-19). |
| A-10 | Campagnes et contrôles | **Bloqué back** | `/admin/rapport[/:annee]` (tableau de bord : jauges, tâches, échéances, activité) ; `/admin/rapport/:annee/campagne` (`campaign-stepper`, transitions PREPARATION → SAISIE → REVUE → CLOTUREE avec conditions et passage forcé motivé, `campaign-rules.ts`) ; `/admin/rapport/:annee/controles` (bloquants / avertissements, ignorer avec motif) ; `/admin/rapport/:annee/recapitulatif` ; `/admin/rapport/:annee/apercu` (document paginé HTML, vignettes) | rapport-activite | non | Endpoints Y-17, Y-18, Y-20. En prod, le tableau de bord n'affiche qu'un récapitulatif **provisoire calculé dans le navigateur** (`report-rules.ts`) et « Le suivi de la campagne n'est pas encore disponible ». Aperçu PDF serveur désactivé (`reportPreviewPdf`). |
| A-11 | Page « Rapports » | **Bloqué back** | `/admin/rapport/:annee/rapports` et `/admin/rapports` (`report-files-page`, `version-card` provisoire/finale, taille, SHA-256, `generate-dialog` DOCX/PDF/XLSX/ZIP, `generation-progress`, `signed-version-upload`) | rapport-activite | non | Génération réelle (Word conforme au modèle, PDF, Excel), lien signé 10 min, 403 : tout côté serveur (Y-20). En mock : « Jeu de données fictif, aucun fichier réel n'est produit ». |
| A-12 | Recherche | **Partiel** | Intégrée à `/publications` (`search-bar` avec suggestions, `search-filters` facettes avec effectifs, `search-results`, extraits surlignés `highlight-text` + n° de page, tri, pagination, état complet dans l'URL `?q=&mode=&type=&annee=&axe=&langue=&classement=&tri=&page=`) ; `services/publication-search.service.ts` | backoffice-v2 | non | **Pas de mode hybride** : seulement `mots` (lexical, via `/api/publications/recherche`) et `sens` (sémantique, `/api/ia/recherche`). **Recherche sur les métadonnées des publications seulement**, pas sur les documents (Partie 3). `GET /api/search` et `/api/search/suggest` (drapeau `searchApi`) absents du back **et de `backend-todo.md`** ; sans eux, autocomplétion et n° de page ne sont pas alimentés. |
| A-13 | Documents | **À faire** | Aucune route `/documents`, `/thematiques`, aucun écran `admin/documents`, aucun service | — | non | Fiche document, page « Thématiques », back-office Documents (téléversement par lot, liste avec statuts, écran de vérification PDF + champs avec confiance, visibilité). Seuls réutilisables : `file-dropzone`, `data-table`, `status-pill`, `side-panel`, `rich-text-editor`. |
| A-14 | Intégration et démo | **À faire** | — | — | non | Aucune fusion dans `main`, pas de branche `dev`, **aucun Dockerfile ni `docker-compose.yml`** dans le dépôt, **aucun test de bout en bout** (12 `.spec.ts` générés par la CLI seulement), `README.md` = modèle Angular par défaut, pas de scénario de démo écrit. |

---

## 3. Éléments ajoutés depuis la liste

| Élément | Statut | Preuve (routes, fichiers) | Branche | Fusionné | Ce qui manque précisément |
|---|---|---|---|---|---|
| Projets (liste, détail, admin) | **Partiel** (fonctionne en mode dégradé) | `/projets` (`projects-page` : filtres, tableau/cartes, stats), `/projets/:slug` (`project-page` : hero, équipe, partenaires, lots, frise, bandeau de financement), ancienne URL `/projects?projet=` redirigée ; `/admin/projets`, `/admin/projets/nouveau`, `/:id`, `/:id/modifier` (`project-editor`, lots, livrables en Kanban et calendrier) ; carrousel de l'accueil | backoffice-v2 | non | Branché sur le **vrai** `/api/moderateur/projects` (titre, description, dates, image, URL, `featured`, technologies) ; les autres champs sont masqués. Modèle complet B-4 (`projectsApi`). L'administrateur ne peut pas écrire (Y-3, message affiché). Logos `src/assets/funding/*.svg` non fournis (mention seule affichée). |
| Le laboratoire | **Bloqué back** | `/laboratoire` (`lab-page` : intro, mission/vision/histoire en zigzag, frise historique, fonctionnement, témoignages, **organigramme** construit depuis axes + chercheurs + doctorants + directeur, chiffres, équipe de direction) ; bloc « À propos » de l'accueil ; édition dans Paramètres › Le laboratoire (`lab-presentation-admin`) | laboratoire | non | `GET/PUT /api/laboratoire/presentation` (Y-15). En prod, seuls l'en-tête, les chiffres et l'équipe s'affichent (et ils dépendent eux-mêmes d'endpoints absents). |
| Pied de page | **Fait** | `site-footer` (liens, coordonnées depuis `SiteSettingsService`, logos tutelles, réseaux), `data/site-links.ts` | laboratoire | non | Coordonnées vides tant que Y-14 n'existe pas (aucune valeur inventée : comportement voulu). Logos des tutelles encore dans `data/partners.ts`. |
| Actualités (liste, détail, admin) | **Partiel** (fonctionne en mode dégradé) | `/actualites` (catégories, une, pagination), `/actualites/:slug` (`news-article-page` : sommaire, partage, articles liés, `og:image`) ; `/admin/actualites` (`news-admin`, `news-form-panel` éditeur riche, `news-link-picker`) ; section de l'accueil | actualites | non | Branché sur le **vrai** `/api/moderateur/news` (slug calculé `titre-{id}`, chapeau tiré du contenu, image/axe/une/programmation masqués). Modèle complet B-5 (`newsApi`). Administrateur refusé en écriture (Y-3). |
| Pages légales et crédits | **Partiel** | `/confidentialite`, `/mentions-legales` (`legal-page` : sommaire, « En bref », articles) ; `/credits` (`credits-page`, généré par `npm run credits` → `public/credits.json`) ; édition Paramètres › Pages légales (`legal-pages-admin`) ; brouillons `legal/legal-drafts.ts` | pages-legales-404 | non | Pages légales : texte d'attente « en cours de rédaction » tant que Y-16 n'existe pas, et contenu à valider par le labo (hébergeur, déclaration INPDP, durées de conservation). Crédits : **fait**. |
| Page 404 | **Fait** (avec réserve) | Route `**` → `not-found-page` (animation `desk-lamp`) ; `RESPONSE_INIT` fixe **`status = 404`** en SSR ; `app.routes.server.ts` rend `**` en `RenderMode.Server` | pages-legales-404 | non | **« Soft 404 »** sur les fiches dont le slug est inconnu (`/chercheurs/x`, `/projets/x`, `/actualites/x`, `/evenements/x`…) : elles affichent un état « introuvable » mais répondent **200** (seule `NotFoundPage` pose le 404). |
| Paramètres généraux | **Bloqué back** | `/admin/parametres[/:onglet]` : Général (`general-settings`, `logo-uploader`), Le laboratoire, Coordonnées (`contact-settings`, `map-position-picker`), Réseaux sociaux, Référencement (`seo-settings`, `seo-preview`), Pages légales, Direction, Mon compte ; garde `unsavedSettingsGuard` + barre « modifications non enregistrées » ; onglets filtrés par rôle | backoffice-v2 | non | `GET /api/parametres`, `PUT /api/admin/parametres/*`, fichiers (Y-14). **Attention :** `backend-todo.md` et `site-settings.service.ts` présentent `GET/PUT /api/parametres/contact` comme « existant », or **aucun contrôleur du back ne l'expose**. Seul « Mon compte » est réel (`/api/compte/moi`). |
| Messages de contact | **Bloqué back** | `/admin/messages` (`inbox-page`, liste, lecture, note interne, actions groupées, pastille de compteur) | backoffice-v2 | non | B-3 (+ Y-12 pour l'audit). Le formulaire public n'envoie pas encore `pageOrigine`. |
| Connexion (avec Google) | **Partiel** | `/auth` (`auth-page` : connexion / inscription avec domaines d'intérêt, `?mode=inscription`, `?redirect=`, `guestGuard`, panneau visuel) ; `google-signin-button` + `google-auth.service.ts` (Google Identity Services) ; doc `docs/google-login.md` | login | non | `googleClientId` vide → **bouton Google masqué** ; `POST /api/auth/google` absent (Y-21). **« Mot de passe oublié » absent du front** alors que Y-21 décrit les endpoints. Inscription/connexion classiques : **réelles**. |
| Tableau de bord du rapport et campagne | **Bloqué back** | voir A-10 | rapport-activite | non | Y-17, Y-18. |
| Tableau de bord admin | **Fait** | `/admin` (`dashboard-page` : tuiles, graphiques, en attente, activité) | backoffice-v2 | non | Chiffres calculés côté front à partir des listes réelles ; blocs audit/propositions sur mocks (Y-7, B-2, Y-11). |

---

## 4. Écarts avec le cahier des charges relevés dans le code

### Données fictives visibles en production
- **Aucune donnée de `src/app/mocks/` n'atteint la production** : `useMocks: false` dans `environment.ts`, mocks
  chargés par `import()` dynamique uniquement si le drapeau est vrai. ✔
- `src/app/data/partners.ts` : liste de partenaires marquée « **À CONFIRMER PAR L'ÉQUIPE** » (Jeju National
  University, Incheon National University, Union européenne) affichée sur l'accueil et le pied de page en prod.
- `src/app/data/hero-slides.ts` : images d'illustration génériques (câbles, serveurs) dans le carrousel de l'accueil.

### Valeurs écrites en dur
- `environment.ts` (configuration de **production**) : `production: false`, `apiUrl: 'http://localhost:8080/api'`,
  `captcha.challengeUrl: 'http://localhost:8080/api/captcha/challenge'`. Aucun `environment.prod.ts`.
- Indicatif `+216` par défaut dans `contact-form` et `contact-settings` (acceptable, pays du labo).
- Logos des tutelles dans `data/partners.ts` au lieu des paramètres (Y-15).
- Aucune URL `localhost` en dur dans les services ✔ (correction de la section 8 du PDF faite).

### `100vw`
- Les usages sont dans `min(…, 100vw)`, `calc(100vw - 32px)` ou des attributs `sizes` d'images : sans risque. ✔
- Deux `width: 100vw` sur des éléments `position: fixed` (`shared/lightbox/lightbox.css:2`,
  `admin/audit/audit-diff-dialog/audit-diff-dialog.css:67`) : pas de défilement horizontal de la page, mais
  `100%`/`inset: 0` serait plus sûr sous Windows (barre de défilement).

### `console.log` / `alert()`
- `console.*` : **0** dans `src/app` ✔ (seul `server.ts` journalise le démarrage du serveur Express, normal).
- `alert()` / `confirm()` natifs : **0** ✔.
- **`prompt()` natif : 4 occurrences** : `shared/rich-text-editor/rich-text-editor.ts:90,101,103` (lien, image,
  texte alternatif) et `director/director-admin/director-admin.ts:129` (lien). À remplacer par un petit dialogue.

### Pages sans guard
- Tout `/admin/**` est protégé par `adminAreaGuard` (membre connecté) ; les pages sensibles par `staffGuard` ou
  `adminOnlyGuard`. ✔
- Pages admin sans `staffGuard` mais filtrées dans le composant selon le rôle : `projets`, `actualites`,
  `rapport`, `rapport/:annee/formulaires`, `recapitulatif`, `import`, `parametres`, `mes-*`. Conforme (le
  chercheur y a accès à son périmètre), mais **la sécurité réelle dépend du back** (Y-5, A-4).
- `/dashboardRechercheur` : redirigé vers `/admin` (guardé) ✔. `authGuard` (`guards/auth.guard.ts`) n'est plus utilisé.

### Textes ou chiffres inventés
- Aucun chiffre inventé dans les templates publics ✔ : les compteurs absents valent `null` et sont masqués
  (« jamais de valeur inventée », `home-data.service.ts`, `site-settings.defaults.ts`).
- Brouillons des pages légales (`legal/legal-drafts.ts`) : texte rédigé par nous, **non publié** tant qu'il n'est
  pas validé (comportement voulu).

### Liens cassés
- **`/laboratoire/masteriens`** : pas de route liste ; tout lien direct tombe sur la 404.
- **Soft 404** des fiches au slug inconnu (voir section 3).
- **En production, avec le back actuel**, les pages suivantes sont vides ou en erreur parce que leur endpoint
  n'existe pas : `/chercheurs`, `/chercheurs/:slug`, `/laboratoire/directeur`, `/laboratoire/doctorants`, fiches
  doctorants/mastériens, `/axes`, `/axes/:slug`, `/evenements`, `/evenements/:slug`, `/contact` (envoi + captcha),
  `/laboratoire` (partiellement), pages légales (texte d'attente).

### Hors front, mais visible à la démo
- `backendweb-limtic/.../JwtService.java` **modifié et non commité** : ajoute un **secret JWT par défaut en dur**
  (`@Value("${application.jwt.secret:404E63…}")`). À ne pas commiter tel quel (section 8 du PDF).
- `.gitignore` racine cible encore `frontend/` et `backend/` ; 8 PDF de `backendweb-limtic/uploads/` sont versionnés.
- `GET /api/publications/**` réservé à MODERATEUR/ADMIN sauf les 5 chemins publics listés dans `SecurityConfig` :
  la page publique fonctionne, mais tout nouveau chemin public (ex. `/export`) devra être ajouté à la liste.

---

## 5. Dépendances back

Endpoints attendus par les écrans « Bloqué back ». ⚠ = **absent de `docs/backend-todo.md`** (à ajouter et à
attribuer : proposition de membre entre parenthèses).

| Écran (tâche) | Endpoint(s) attendu(s) | Réf. | Membre |
|---|---|---|---|
| Chercheurs publics (A-04, A-03 compteurs) | `GET /api/chercheurs`, `/{slug}`, `/{slug}/publications`, `/encadrements`, `/projets`, `/co-auteurs` | ⚠ | Iheb (proposé) |
| Doctorants / mastériens publics (A-05) | `GET /api/{doctorants,masteriens}`, `/{slug}`, `/{slug}/publications`, `/{slug}/documents` | ⚠ | Iheb (proposé) |
| Doctorants / mastériens admin (A-08) | `GET/POST/PUT/DELETE /api/admin/{doctorants,masteriens}`, `/soutenance`, `/photo`, `/export` | I-1 | Iheb |
| Cadres (A-08) | `/api/admin/cadres` (CRUD + photo) | I-2 | Iheb |
| Axes publics et admin (A-06, A-03) | `GET /api/axes`, `/api/axes/{slug}`, `/membres`, `PUT /api/admin/axes/{id}` ; filtres `?axe=` sur publications, projets, événements, partenaires | I-3 (⚠ liste `GET /api/axes` et sous-ressources non citées) | Iheb |
| Directeur (A-05) | `GET /api/laboratoire/directeur`, `PUT /api/admin/laboratoire/directeur` | ⚠ | Yassine (proposé, avec Y-6/Y-15) |
| Statistiques publiques (A-03) | `GET /api/public/stats` (chercheurs, publications, doctorants, projets) | ⚠ | Yassine (proposé, avec Y-11) |
| Publications : détails, rejet, propriété (A-07, A-08) | `details` dans `POST/PUT /api/publications` et la réponse ; `motif` dans `PATCH …/statut` ; 403 si non-auteur | A-1, A-2, A-4 | Ahmed |
| Pré-remplissage DOI (A-08) | `GET /api/publications/doi?valeur=` | A-3 | Ahmed |
| Export publications serveur (A-07) | `GET /api/publications/export?format=bibtex\|csv` | ⚠ (facultatif : export local en place) | Ahmed (proposé) |
| Événements publics (A-06, A-03 agenda) | `GET /api/evenements`, `/calendrier?mois=`, `/{slug}`, `/{slug}/lies`, `/a-la-une`, `/agenda.ics` | ⚠ | Brahim (proposé) |
| Événements admin (A-08) | `/api/admin/evenements` (multipart), `/propositions` | B-1, B-2 | Brahim |
| Contact public (A-06) | `POST /api/contact` (+ `pageOrigine`), `GET /api/captcha/challenge` (ALTCHA) | ⚠ (captcha) / B-3 | Brahim |
| Messages (ajout) | `/api/admin/messages`, `/compteurs` | B-3, Y-12 | Brahim, Yassine |
| Projets (ajout) | `/api/projets…`, `/api/admin/projets…` | B-4 | Brahim |
| Actualités (ajout) | `/api/actualites…`, `/api/admin/actualites…` | B-5 | Brahim |
| Droits admin sur news/projets | `hasAnyRole('ADMIN','MODERATEUR')` | Y-3 | Yassine |
| Journal d'audit (A-08) | `GET /api/admin/audit`, `/{id}`, `/utilisateurs`, `/export`, `/recent` | Y-7 | Yassine |
| Import (A-08) | `POST /api/import/{type}/verification`, `POST /api/import/{type}`, `GET /api/import/taches/{id}`, `DELETE /api/import/{id}` | Y-13 | Yassine (+ Iheb pour les règles membres) |
| Paramètres, coordonnées (ajout, A-06 contact) | `GET /api/parametres`, `GET/PUT /api/parametres/contact` (⚠ présenté comme existant, **absent du back**), `PUT /api/admin/parametres/*`, fichiers | Y-14 | Yassine |
| Le laboratoire (ajout) | `GET/PUT /api/laboratoire/presentation` | Y-15 | Yassine |
| Pages légales (ajout) | `/api/pages-legales/{code}`, `/api/admin/pages-legales…` | Y-16 | Yassine |
| Rapport : campagnes, tableau de bord (A-10) | `/api/report/campaigns…`, `/{year}/progress`, `/checks`, `/summary`, `/tasks`… | Y-17, Y-18 | Yassine |
| Rapport : formulaires, validation (A-09) | `/api/forms/{code}…`, `/api/report/{year}/records…`, `/validation-queue` | Y-19 | Yassine (+ Iheb, Ahmed, Brahim pour les champs) |
| Rapport : contrôles, aperçu, génération, versions (A-10, A-11) | `/checks/details`, `/preview`, `/preview.pdf`, `/generate`, `/tasks/{id}`, `/versions`, `/files/{id}/download` | Y-20 | Yassine |
| Connexion Google, mot de passe oublié | `POST /api/auth/google`, `/mot-de-passe-oublie`, `/reinitialiser` ; + `googleClientId` | Y-21 | Yassine |
| Recherche (A-12) | `GET /api/search?q=&mode=lexical\|semantic\|hybrid…`, `GET /api/search/suggest` | ⚠ | Équipe IA / Partie 3 (à attribuer) |
| Documents (A-13) | `POST/GET/PATCH/DELETE /api/documents…`, `/publish`, `/reprocess`, `/file`, `/similar`, `GET /api/themes` | ⚠ (section 6.5 du PDF) | Équipe IA / Partie 3 (à attribuer) |

---

## 6. Ce qui reste, par priorité (évaluation début décembre)

Charge : **P** = petite (≤ ½ jour), **M** = moyenne (1 à 2 jours), **G** = grosse (≥ 3 jours).

### (1) Indispensable pour la démo
| # | Action | Tâche | Charge |
|---|---|---|---|
| 1 | **Fusionner la pile dans `main`** (avance rapide jusqu'à `feature/login`, voir section 7) : corrige aussi l'échec de compilation de `main` | A-14 | P |
| 2 | **Faire compléter `backend-todo.md`** avec les endpoints publics manquants (⚠ section 5 : chercheurs, doctorants, directeur, événements publics, axes publics, contact + captcha, stats, paramètres/contact) et les attribuer : sans eux, les pages publiques du mail de l'encadrant (« une page par chercheur ») sont vides en prod | A-04, A-05, A-06 | P (rédaction) |
| 3 | **Décider du mode de démo** : soit back complété, soit démo en `ng serve` avec mocks ; dans tous les cas écrire le **scénario de démonstration** (visiteur → chercheur → admin → directeur, rapport) | A-14 | P |
| 4 | **Configuration de production** : `environment.prod.ts` (ou variables injectées au build) avec `production: true`, `apiUrl` relatif (`/api`) et `challengeUrl` ; `fileReplacements` dans `angular.json` | A-02 | P |
| 5 | **Docker Compose** : Dockerfile front (build SSR + `node server.mjs`), back, PostgreSQL + pgvector, Ollama ; reverse proxy `/api` | A-14 | M |
| 6 | **Documents (Partie 3, niveau 1)** : back-office téléversement + liste avec statuts + écran de vérification (PDF à gauche, champs à droite), fiche document, page Thématiques. Partie 3 = 20 % de la note | A-13 | G |
| 7 | **Recherche** : ajouter le mode hybride (`mode=hybride`) et brancher `/api/search` dès qu'il existe ; ou ouvrir la recherche aux documents | A-12 | M |
| 8 | **Lien `/laboratoire/masteriens`** : ajouter la route liste (redirection vers `doctorants?type=masteriens`) | A-05 | P |

### (2) Important
| # | Action | Tâche | Charge |
|---|---|---|---|
| 9 | Intercepteur d'erreurs global (toast réseau, 403, 5xx, hors ligne), en complément de `jwt.interceptor` | A-02 | P |
| 10 | Compteurs de l'accueil : calculer chercheurs et doctorants depuis `/api/chercheurs` et `/api/doctorants` dès qu'ils existent (ou `/api/public/stats`) | A-03 | P |
| 11 | Page « Ma fiche » pour le chercheur (modifier sa propre page : bio, photo, liens, axes) | A-04 | M |
| 12 | Autocomplétion dans les formulaires du rapport (membres, encadrants, publications) en réutilisant `person-picker` | A-09 | M |
| 13 | Vrai statut 404 en SSR sur les fiches au slug inconnu (`RESPONSE_INIT` dans les pages de détail) | 404 | P |
| 14 | « Mot de passe oublié » et réinitialisation côté front (Y-21) | Connexion | P |
| 15 | Remplacer les 4 `prompt()` par un dialogue (éditeur riche, direction) | Qualité | P |
| 16 | Bandeau vertical de la charte + logo LIMTIC en SVG (clair/sombre) | A-01 | P |
| 17 | Tests de bout en bout (Playwright) sur 5 parcours clés : accueil, fiche chercheur, recherche, connexion, soumission de publication | A-14 | M |
| 18 | README réel (installation, environnements, mocks, Docker) | A-14 | P |

### (3) Si le temps le permet
| # | Action | Tâche | Charge |
|---|---|---|---|
| 19 | i18n : externaliser les textes des pages publiques (aujourd'hui 4 composants) | A-02 | G |
| 20 | Réduire le bundle initial (778 kB sur `feature/login` → < 500 kB : chargement différé du chatbot, de Leaflet…) et les CSS > 4 kB | Qualité | M |
| 21 | Confirmer ou retirer les partenaires « À CONFIRMER » et remplacer les images génériques du carrousel | A-01 | P |
| 22 | Logos de financement `src/assets/funding/` (PRIMA, UE) à fournir | Projets | P |
| 23 | Supprimer `authGuard` inutilisé ; rendre `leaflet` compatible ESM (ou l'autoriser dans `allowedCommonJsDependencies`) | Qualité | P |

---

## 7. Ordre de fusion conseillé

Les branches étant **empilées**, il n'y a **pas de fusion croisée à faire** : `feature/login` contient déjà toutes
les autres. Deux options :

**Option A (recommandée, la plus simple) :**
```
git switch main
git merge --ff-only feature/login        # avance rapide, aucun conflit possible
git push origin main
```
Puis créer `dev` depuis `main` pour la suite (Documents, recherche, Docker).

**Option B (si l'on veut des étapes de relecture) :** avancer `main` branche par branche, dans l'ordre de la pile :
`feature/backoffice-v2` → `feature/laboratoire` → `feature/actualites` → `feature/pages-legales-404` →
`feature/rapport-activite` → `feature/login`. Chaque étape est aussi une avance rapide (0 conflit).

**Conflits probables :**
- **Aucun** entre les branches de la pile (historique linéaire, vérifié).
- **`backup/backoffice-v1` : ne pas fusionner.** Elle diverge de `main` et un `git merge-tree` simulé avec
  `feature/login` donne **87 fichiers en conflit**. À garder comme archive (ou à supprimer).
- **`stash@{0}` « accueil-version-recente »** : ancien footer (`src/app/footer/`, supprimé depuis) et
  `JwtService.java` ; à abandonner (`git stash drop`) après vérification.
- **Fichiers non suivis** dans le répertoire de travail (`src/assets/reference/*`, `../docs/`,
  `../publications-avant-refonte-backup/`) : ils ne bloquent pas la fusion ; décider s'ils sont commités
  (les captures de référence) ou ignorés.
- **`JwtService.java` modifié** (secret par défaut en dur) : à **ne pas** inclure dans le commit de fusion ;
  à traiter par Yassine avec la correction « secrets dans `application.properties` ».
- **Côté équipe** : les branches front ne touchent que `webfront-limtic/` (vérifié), donc pas de conflit avec
  le travail back des autres, à condition qu'ils partent du nouveau `main`.
