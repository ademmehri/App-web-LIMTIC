# Back-office : besoins côté back

Ce document liste ce que le front de l'espace d'administration (`/admin`) attend du back. Le front ne
modifie pas `backendweb-limtic/`.

En attendant ces endpoints, le front fonctionne avec des données fictives (`src/app/mocks/`). Elles
ne sont actives qu'en développement (`useMocks` dans `environment.development.ts`). En production,
un écran sans endpoint affiche « Chargement impossible » ou « indisponible », jamais un chiffre
inventé.

**Priorités**
- **P1** : bloquant ou sécurité.
- **P2** : écran ou fonction sur données fictives.
- **P3** : confort ou performance.

Chaque entrée indique l'endpoint, le besoin, le format JSON attendu et la priorité.

## État après la fusion du 27/11/2026 (`main` = front + parties Iheb et Brahim)

**Fait côté back et branché côté front** (drapeaux `membersApi`, `eventsApi`, `contactApi` à `true`) :
- membres publics : `/api/public/chercheurs`, `/{id}`, `/directeur`, `/doctorants`, `/masteriens`, `/axes`, `/{id}` ;
- administration : `/api/admin/doctorants`, `/masteriens`, `/cadres`, `/etablissements` (lecture), statut de
  validation via `GET /api/forms/resume`, export `GET /api/admin/csv/{categorie}/export` ;
- événements : `/api/moderateur/events` (liste, détail, création, modification, suppression, programme PDF) ;
- contact : `POST /api/contact/messages`, `/api/contact/admin/messages` (liste, lu, suppression).

Les fiches publiques utilisent des adresses `{nom-prenom}-{id}` (`/chercheurs/ben-salah-karim-12`) : le front extrait
l'identifiant et appelle l'API ; un slug sans identifiant renvoie un vrai 404.

**Disponible côté back mais sans écran front** (à brancher quand l'écran existera) : thèses, mastères soutenus,
habilitations, grade → corps, « Ma fiche » (`/api/chercheur/ma-fiche`), encadrements du chercheur
(`/api/chercheur/mes-doctorants`…), workflow `soumettre/valider/rejeter`, import CSV `/api/admin/csv/{categorie}/import`,
conventions, galerie globale, documents (`/api/documents`), recherche documentaire (`/api/search`, `/hybrid`,
`/autocomplete`, `/themes`, `/{id}/similar`), évaluation (`/api/search/evaluation`).

### Phase 1 Yassine (branche `feature/backend-yassine`) : sécurité et rôles — **fait**
- `ROLE_DIRECTEUR` (super-administrateur) : hiérarchie `ROLE_DIRECTEUR > ROLE_ADMIN` et `> ROLE_MODERATEUR`, donc toute
  règle `hasRole('ADMIN')` vaut aussi pour le directeur. Attribution : `PATCH /api/admin/comptes/{id}/role` vers
  `ROLE_DIRECTEUR`, réservée au compte lié à la fiche chercheur marquée `directeur` (même règle que `AdminAccess.isDirector()`
  côté front, qui reconnaît donc ce compte sans modification), par le directeur, ou par un administrateur tant qu'aucun
  directeur actif n'existe. Le compte du directeur n'est modifiable que par lui-même ou un autre directeur ; personne ne
  change son propre rôle ni ne désactive ou supprime son propre compte. Rôle refusé à la création de compte.
- `POST /api/auth/inscriptionAdmin` : directeur seulement (il était public), renvoie un `CompteDto` sans jeton.
- Premier administrateur créé au démarrage depuis `ADMIN_EMAIL` / `ADMIN_PASSWORD` si aucun administrateur n'existe.
- Secrets : `DB_PASSWORD`, `JWT_SECRET` (Base64 ≥ 32 octets), `CIN_KEY` (32 caractères), `TURNSTILE_SECRET_KEY` vérifiés
  au démarrage (échec avec la liste des variables manquantes) ; modèle `backendweb-limtic/.env.example`.
- `AuthResponse` contient aussi `tokenType` et `expiresIn` (secondes ; le jeton d'accès dure aujourd'hui 24 h).
- Un compte désactivé perd l'accès immédiatement (filtre JWT et `refresh-token` refusés).
- `/api/ia/**` et `/api/chat/**` : 20 requêtes par minute par compte (sinon par IP), 429 + `Retry-After`
  (`IA_LIMITE_REQUETES`, `IA_LIMITE_FENETRE_SECONDES`).
- CORS : origines lues dans `CORS_ORIGINS` ; `Retry-After` et `Content-Disposition` exposés au navigateur.
- 403 en JSON `{ statut, erreur, code: "ACCES_REFUSE", message, chemin, timestamp }` ; 401 pour un visiteur.

### Phase 2 Yassine (branche `feature/backend-yassine`) : contenus publics du site — **fait côté back**
Les formats sont ceux des modèles Angular (`site-settings.model.ts`, `lab.model.ts`, `legal.model.ts`,
`director.model.ts`, `KeyFigures`). Lecture publique en `GET` seulement ; écritures sous `/api/admin/**`.
- `GET /api/public/stats` → `{ chercheurs, doctorants, publications, projets, thesesSoutenues, axes, paysPartenaires }` :
  chercheurs `ACTIF`, doctorants `EN_COURS`, publications `PUBLIEE`, tous les projets ; `thesesSoutenues` (doctorants
  `SOUTENU` + thèses avec soutenance, sans doublon) et `axes` à `null` s'il n'y en a aucun ; `paysPartenaires` toujours
  `null` (aucun pays enregistré, à calculer avec B-4). **Front** : brancher `HomeDataService.keyFigures()`.
- Paramètres (Y-14) : `GET /api/parametres`, `GET /api/parametres/contact` (public) ; `PUT /api/admin/parametres/contact`
  (alias `PUT /api/parametres/contact`, champs `fax`, `codePostal`, `ville`, `pays`, `horaires`, `reseaux.*`,
  `reseauxMasques` et `conservationMessagesMois` enregistrés), `PUT /api/admin/parametres/{identite|seo|reseaux}`,
  `POST|DELETE /api/admin/parametres/fichiers/{logo-clair|logo-sombre|favicon|partage}` (multipart `fichier`, type
  reconnu au contenu, SVG nettoyé ; logos SVG/PNG 2 Mo, favicon PNG/ICO 512 Ko, partage JPEG/PNG 2 Mo).
  Administrateur et directeur. Sans saisie : nom et acronyme actuels, aucune coordonnée ni logo inventés.
  L'image de partage ne change que par l'envoi de fichier (`seo.image` reçu par `PUT …/seo` est ignoré).
- Fichiers servis par `GET /api/fichiers/{nom}` (URL absolue construite avec `API_URL_PUBLIQUE`), cache d'un an,
  `Content-Security-Policy: sandbox`.
- Laboratoire (Y-15) : `GET /api/laboratoire/presentation` (témoignages avec accord seulement),
  `GET|PUT /api/admin/laboratoire/presentation` (multipart `donnees` + `photo_{section}_{0|1}`, `couverture`, `video` MP4
  80 Mo, `photoFonctionnement`, `temoignage_{n}` ; images JPEG/PNG/WebP 5 Mo). Fichiers inutilisés supprimés après
  l'enregistrement. Administrateur et directeur.
- Pages légales (Y-16) : `GET /api/pages-legales/{code}` renvoie la **dernière version publiée** (un brouillon en cours
  ne la remplace pas) ; `GET /api/admin/pages-legales/{code}` (administrateur et directeur) ;
  `PUT /api/admin/pages-legales/{code}` et `PUT /api/admin/pages-legales/complements` : **directeur seulement**.
  Publication : `resume` obligatoire, version complète ajoutée à l'historique, `dateMiseAJour` fixée. Contenu nettoyé
  côté serveur (liste blanche B-5 + liens relatifs).
- Direction : `GET /api/laboratoire/directeur` (public), `PUT /api/admin/laboratoire/directeur` (multipart `donnees`,
  `signature` PNG/SVG 1 Mo, `portrait` PNG/WebP 3 Mo ; **directeur seulement**). Réutilise la fiche d'Iheb :
  `motHtml` ↔ `Chercheur.motDuDirecteur` (HTML nettoyé), `telephone` ↔ `Chercheur.telephone` ; fonction, titres,
  citation, signature, portrait et parcours sont stockés à part. `chercheur` est au format de
  `GET /api/public/directeur` (`ChercheurDetailDto`). `chercheurSlug` doit désigner le directeur actuel (le changement
  de directeur reste sur la fiche chercheur). **Front** : `DirectorService` peut appeler ces deux routes même avec
  `membersApi`, en convertissant `chercheur` avec `toResearcherProfile`.
- Journal : chaque modification écrit une ligne `[AUDIT] entite=PARAMETRES action=… groupe=…` (log) ; branchement sur
  le journal d'audit (Y-7) en phase 5 via `JournalParametres`.
- Reste : `logos.tutelles[]`, purge automatique des messages selon `conservationMessagesMois`, directeur adjoint.

### Phase 3 Yassine (branche `feature/backend-yassine`) : moteur du rapport, partie 1 — **fait côté back**
Formats de `report.model.ts` ; règles de `campaign-rules.ts` et `form-rules.ts`. Lecture : chercheur, administrateur,
directeur (un chercheur ne reçoit que ses lignes, quel que soit `mine`) ; pilotage, validation, « Néant », file de
validation, points d'attention, activité : administrateur et directeur ; **forçage et réouverture : directeur seulement**.
- Rubriques : configuration F1 à F18 côté back (`Rubriques.java`, `GET /api/report/rubriques`), vérifiée à chaque
  build contre `report-sections.config.ts` (intitulés, groupes, sources, colonnes, complétude, unités) : modifier les deux.
- Campagnes : `GET|POST /api/report/campaigns`, `GET /api/report/campaigns/{year}`, `PATCH …/status`
  (`{ statut | etape, motif?, force? }`), `GET …/transition-checks`, `PUT …/settings`, `POST …/carry-over` (`{ apercu }`).
  Arrêté du budget au 31/10 par défaut. Refus : **409** `{ code, message, details? }` avec `code` =
  `CONDITIONS_NON_REMPLIES` (conditions manquantes dans `details`), `CONDITION_IMPERATIVE`, `PASSAGE_IMPOSSIBLE`,
  `ETAPE_CAMPAGNE`, `NEANT_REFUSE`, `CAMPAGNE_EXISTANTE` ; 403 pour un forçage ou une réouverture hors directeur ;
  400 pour un motif manquant. `reunions` vide, `relancesDisponibles: false`, `versionFinale: null` (phases suivantes).
- Clôture : verrouille les lignes validées de l'année ; réouverture (motif) : VERROUILLE → VALIDE. Contrôles :
  interface `ControleRapport` (phase 4 pour les autres) avec un premier contrôle **`LIGNES_SOUMISES` bloquant** ;
  comme la condition « Aucun contrôle bloquant » est impérative, **une ligne « Soumis » empêche la clôture, même forcée**.
  `GET /api/report/{year}/checks` → `{ bloquants, avertissements }`.
- Lignes : `GET /api/report/{year}/sections` (= `/progress`), `GET …/sections/{code}/records?mine=`,
  `PATCH …/sections/{code}` (`{ neant, motif? }`), `GET …/records?mine=&etat=&rubrique=&auteur=&page=&size=`,
  `GET …/records/{id}`, `GET …/records/{id}/history`, `PATCH …/records/{id}/status` (`{ etat, motif? }`),
  `POST …/records/bulk-status` (`{ ids, etat, motif? }` → `{ traites, erreurs: [{ id, message }] }`),
  `POST …/records/bulk-validate` (`{ ids }` → `{ valides, erreurs }`),
  `GET …/validation-queue?onglet=&rubrique=&auteur=&axe=&q=&page=&size=` (→ `{ items, total, page, size }`),
  `GET …/tasks`, `GET …/my-tasks`, `GET …/alerts`, `GET …/activity`.
  Identifiant d'une ligne : `{categorie}-{id}` (`doctorants-12`, `ouvrages-3`, `lignes-rapport-55`).
- Cycle : celui du `WorkflowService` d'Iheb pour **toutes** les lignes (y compris ses endpoints
  `/api/forms/{categorie}/{id}/…`) : étape de la campagne respectée, **l'auteur ne valide ni ne rejette sa propre saisie
  (sauf directeur)**, retrait d'une ligne soumise par son auteur pendant la saisie (`etat: BROUILLON`), historique de chaque
  action. Les données du site sans cycle propre (F1 paramètres, F7 publications, F15 événements, F16 conventions, F17
  projets) reçoivent une ligne du rapport par année. Appartenance à l'année : `anneeReference` pour les fiches d'Iheb et
  les formulaires du rapport ; date de l'élément pour publications, événements, conventions et projets.
- Formulaires : `GET|PUT /api/forms/F2?annee=` (3 textes, 500 caractères), `GET|PUT /api/forms/F18?annee=` (reliquat et
  totaux calculés, `arrete` = campagne), `POST /api/forms/{F8|F10|F11|F16}`, `PUT|DELETE /api/forms/{code}/{id}`,
  `POST /api/forms/F16/{id}/fichiers/fichier` (PDF 10 Mo, stocké par le service de Brahim). F16 crée une `Convention` de
  Brahim (champ `pays` ajouté). Une ligne validée modifiée repasse « Soumis » ; une ligne soumise se retire avant modification.
- Reprise N-1 : enseignants-chercheurs actifs, doctorants et mastériens en cours, cadres en poste rattachés à l'année
  (remis en brouillon pour la validation de l'année), responsables des rubriques ; aucune donnée annuelle.
- **Front** : aucun format à changer. F9 reste vide tant que les publications n'ont pas de type « chapitre » (Ahmed) ;
  F7 contient toutes les publications publiées de l'année (pas encore de revue ni d'indexation).

### Phase 4 Yassine (branche `feature/backend-yassine`) : récapitulatif calculé et contrôles — **fait côté back**
- Récapitulatif : `GET /api/report/{year}/summary` → format `ReportSummaryDetail` (avec ou sans `detail=true`) :
  `valeurs`, `precedent`, `calculeLe`, `source: "serveur"`, `axes: null`, et `lignes[]` enrichies de `partie`, `intitule`,
  `cle`, `section` et `regle` (texte de `SUMMARY_RULES`). Seules les lignes VALIDE ou VERROUILLE comptent ; source absente :
  `null`. Un chercheur reçoit les chiffres sans la liste des éléments. **N-1** : valeurs figées à la clôture de la campagne
  précédente (`null` tant qu'aucune campagne N-1 n'est clôturée). `GET …/summary/export?format=csv|xlsx` (administration).
- Correspondances : grade → corps = table `grade_corps` d'Iheb (`/api/admin/grade-corps`) ; indexation → « publication
  impactée » : `GET|PUT /api/report/correspondances` (`{ indexationsImpactees: ["Scopus", "Web of Science", "SJR"] }`, défaut).
- Contrôles : les 14 règles de `report-checks.config.ts` (mêmes codes, niveaux, rubriques, messages), évaluées comme
  `report-checks.ts`. **`GET /api/report/{year}/checks` renvoie désormais le détail** (`ReportChecksDetail` + `bloquants`,
  `avertissements`, `reussis`, `ignores`) : compatible avec `ReportChecks` du tableau de bord ; `/checks/details` : même réponse.
  `POST …/checks/run`, `PATCH …/checks/{id}/ignore` (`{ motif }` ≥ 10 caractères, `null` rétablit ; 403 pour un bloquant,
  409 après la clôture). Tous les contrôles bloquants comptent dans la condition impérative de clôture.
- `BILAN_CHIFFRES` : nombres du bilan F2 extraits par Ollama (réponse JSON, 10 s au plus, cache par texte) ; sans réponse
  d'Ollama, le contrôle est **omis** (sans objet). `rapport.controles.ollama.actif`, `rapport.controles.ollama.delai-secondes`.
- **Front** : `PUT /api/admin/parametres/identite` accepte `code` (code de la structure, page de garde F1) : à ajouter au
  formulaire « Identité » (une valeur absente conserve l'actuelle). Tant qu'il est vide, `PAGE_DE_GARDE` reste bloquant.
- Limites des données : II-1 vaut « — » tant que les publications n'ont pas d'indexation (Ahmed) ; II-3 vaut « — » sans
  type « chapitre » ; III-1 compte tous les événements de l'année (pas de champ « organisé par le laboratoire », Brahim).

### Phase 5 Yassine (branche `feature/backend-yassine`) : génération, versions, téléchargement, import — **fait côté back**
- Génération : `POST /api/report/{year}/generate` (`{ formats: ["DOCX","PDF","XLSX","ZIP"], final, withCin }`) → 202
  `{ tacheId }` ; `GET /api/report/tasks/{id}` (format `GenerationTask`, plus `moteur` pour le PDF) ; `DELETE …/tasks/{id}`
  (annulation : rien n'est conservé) ; `POST …/tasks/{id}/files/{format}/retry`. Version finale : campagne en revue ou
  clôturée et 0 contrôle bloquant (409 `VERSION_FINALE_REFUSEE`) ; `withCin` : **directeur seulement** (403), ces versions
  ne sont listées et téléchargeables que par lui. Contenu : **lignes validées seulement**, CIN masqués « •••• 1234 ».
- Fichiers : Word (Apache POI) dans l'ordre de `report-document.ts` (page de garde, titres 2 à 19 numérotés par Word,
  tableaux avec colonne N° et en-tête répété, « Néant », budget avec totaux, récapitulatif), filigrane
  « PROVISOIRE – NON VALIDÉ » en provisoire ; Excel (un onglet par tableau + Identité + Récapitulatif) ; PDF :
  **LibreOffice** (`soffice --headless`) s'il est trouvé (`LIBREOFFICE_PATH`, le PATH ou les dossiers usuels), sinon
  **OpenPDF** (même contenu) ; ZIP des autres formats. Nom : `LIMTIC_Rapport_activite_{année}_v{n}_{provisoire|final}[_avec_CIN].{ext}`.
  Stockage `uploads/rapports/{année}/`, SHA-256 et taille dans `RapportGenere` (jamais réécrit).
- Versions : `GET /api/report/{year}/versions` (format `ReportVersion`) et `?detail=true` (`ReportVersionDetail`, avec
  `telechargeParMoi`) ; `POST|DELETE /api/report/versions/{id}/signed` (PDF vérifié par sa signature `%PDF-`, 20 Mo, version
  finale seulement) ; `PATCH …/archive` (bascule ; refusé pour une version finale). `versionFinale` du détail de campagne
  renseignée.
- Téléchargement : `GET /api/report/files/{id}/download` → `{ url, expireLe }`, lien HMAC-SHA256 valable 10 minutes, propre
  au compte ; l'URL (`/api/report/files/{id}/contenu?u=&exp=&sig=`) s'ouvre sans jeton, droits revérifiés, téléchargement
  enregistré (`GET …/downloads`). Lien falsifié ou expiré : 403.
- Aperçu : `GET /api/report/{year}/preview` (format `ReportPreviewData`, lignes validées ; `cin=true` : directeur) ;
  `GET …/preview.pdf` (même moteur PDF, filigrane, en-tête `X-Moteur-Pdf`).
- Import (assistant `/admin/import`, au-dessus de l'import d'Iheb) : `GET /api/import/{type}/modele`,
  `POST /api/import/{type}/verification`, `POST /api/import/{type}` → 202 `{ tacheId }`, `GET /api/import/taches/{id}`,
  `DELETE /api/import/{importId}` (24 h, auteur ou directeur). Types : chercheurs, doctorants, masteriens, cadres et
  `rapport` (feuilles de ces types) ; publications, événements et projets → 400 (pas encore pris en charge). Contrôles
  serveur de Y-13 ; directeurs et encadrants reconnus par **nom** ou e-mail ; établissement « ISI, Université… » accepté.
  Statut des fiches : `SOUMIS` pour un administrateur (un autre valide), `VALIDE` pour le directeur, `BROUILLON` si la
  campagne de l'année refuse la soumission. Compte rendu : `motsDePasse` des chercheurs créés, renvoyés **une seule fois**.
  `mettreAJour` : doublon signalé en avertissement, la ligne est ignorée (mise à jour à venir).
- **Front** : `statutFiches` peut valoir `SOUMIS` (à ajouter au type `ImportSummary`) ; l'`importId` n'est pas encore
  enregistré sur les fiches (filtre « Voir les fiches importées » à venir).

### Phase 6 Yassine (branche `feature/backend-yassine`) : journal d'audit (Y-7) — **fait côté back**
- Entité `AuditLog` (table `audit_log`) : date, utilisateur (id, nom, e-mail, rôle au moment de l'action), action, type et
  identifiant de l'élément, libellé, origine (`BACK_OFFICE`, `IMPORT`, `SYSTEME`), IP, navigateur, système, motif, fichier et
  nombre de lignes (imports), `avant` / `apres` en JSON. **CIN masqué** « •••• 1234 » (toute clé `cin`, `…Cin`, `cin…`) ;
  clés `motDePasse`, `password`, `mdp`, `token`, `secret`, `hash` **retirées**, à toute profondeur. Aucune entrée n'est
  modifiée ni supprimée (seul `elementSupprime` est posé quand l'élément disparaît : `entiteId` vaut alors `null`).
- Écriture : `AuditService.enregistrer(...)` appelé par les services métier, **après le commit** et dans sa propre
  transaction (une action annulée n'est pas journalisée) ; un échec du journal n'est que consigné dans les logs, **jamais
  propagé** à l'action métier. Import et tâches en arrière-plan : IP, navigateur et origine `IMPORT` transmis au traitement.
  `JournalParametres` et `JournalRapport` (phases 2 à 5) écrivent désormais dans ce journal, sans changement des appels.
- Actions journalisées :

  | Domaine | Actions (type) |
  |---|---|
  | Comptes | création (admin, inscription), modification (identité, rôle, activation, profil par son titulaire, mot de passe — sans valeur), suppression (`COMPTE`) |
  | Connexions | `CONNEXION`, `CONNEXION_ECHOUEE` (e-mail saisi + raison : identifiants invalides, compte désactivé, trop de tentatives ; jamais le mot de passe), `DECONNEXION` |
  | Membres | création, modification (fiche admin, « Ma fiche », fiches des encadrants), suppression : `CHERCHEUR`, `DOCTORANT`, `MASTERIEN`, `CADRE` ; consultation du CIN en clair (`EXPORT`, `CHERCHEUR`) |
  | Workflow (toutes les catégories d'Iheb et du rapport) | `VALIDATION`, `REJET` (motif), soumission et retrait (`MODIFICATION`, statut avant / après) ; type `RAPPORT` pour les lignes du rapport (`entiteId` = `ouvrages-5`), `THESE`, `HABILITATION`, `MASTER_SOUTENU` |
  | Publications | création, modification, suppression ; statut `PUBLIEE` → `VALIDATION`, `REJETEE` → `REJET` (`motif` facultatif ajouté à `PATCH …/statut`) |
  | Événements, projets, actualités | création, modification, suppression (`EVENEMENT`, `PROJET`, `ACTUALITE`) ; publication d'une actualité → `VALIDATION` |
  | Axes, conventions, messages | `AXE`, `CONVENTION` (création, modification, suppression) ; `MESSAGE` : lecture et suppression (le dépôt par un visiteur n'est pas journalisé) |
  | Paramètres | identité, SEO, contact, réseaux (avant / après), fichiers du site, laboratoire, direction, page d'accueil : `PARAMETRES` ; publication d'une page légale : `VALIDATION` |
  | Imports | une entrée `IMPORT` par type importé (fichier, lignes, créées, rejetées), fiches créées avec l'origine `IMPORT` ; annulation ; import CSV d'Iheb |
  | Exports | CSV des membres (motif « avec CIN en clair »), récapitulatif du rapport, export du journal lui-même (`AUDIT`) |
  | Rapport | formulaires F2 à F18 (avant / après), campagnes (création, étapes, forçage, réouverture, reprise, « Néant »), lots, contrôles : `RAPPORT` ; `GENERATION` (et annulation), versions signées et archivage, `TELECHARGEMENT` |

- Endpoints (lecture seule, administrateur et directeur ; `POST`/`PUT`/`PATCH`/`DELETE` → 405) :
  `GET /api/admin/audit?q=&action=&type=&utilisateur=&role=&element=&du=&au=&tri=-date&page=0&taille=25` (taille ≤ 200 ;
  `q` sans accents ni casse sur auteur, e-mail, libellé ; `action=EXPORT` inclut les téléchargements ; `utilisateur=systeme` ;
  `element=TYPE:id` ou `TYPE:libellé` ; `du`/`au` jour à Tunis ou date-heure ISO ; filtre invalide → 400),
  `GET /api/admin/audit/{id}` (+ `dateAvant`, `avant`, `apres`), `/utilisateurs`, `/recent?limite=5` (≤ 50),
  `/export` (CSV `;`, UTF-8 avec BOM, 20 000 lignes au plus, journalisé). Dates en `+01:00` (Africa/Tunis).
  `ip`, `navigateur`, `systeme` : **administrateur et directeur seulement** (champs à `null` pour tout autre lecteur).
- **Front** (à ajouter aux types et à `audit-labels.ts`) : actions `GENERATION`, `PARAMETRES`, `CONNEXION_ECHOUEE`,
  `DECONNEXION` ; types `THESE`, `HABILITATION`, `MASTER_SOUTENU`, `CONVENTION`, `AUDIT` ; rôles `UTILISATEUR` (compte
  sans fiche) et `VISITEUR` (connexion refusée) ; `systeme` vaut « Windows » (Windows 10 et 11 envoient le même en-tête) ;
  `photoUrl` toujours `null`. Le filtre « Export » du front reçoit aussi les téléchargements (comme le mock).
- Reste : thèses, habilitations, mastères soutenus, établissements et grades hors workflow (création / modification
  non journalisées), galerie, téléchargement des PDF publics (publications, programmes, conventions), purge du journal.

### Décision à prendre : captcha du formulaire de contact
Le front utilise **ALTCHA** (preuve de travail), le back de Brahim vérifie un jeton **Cloudflare Turnstile**. Les deux
ne sont pas compatibles : un jeton ALTCHA est refusé par Turnstile en production.

| | ALTCHA (front actuel) | Cloudflare Turnstile (back actuel) |
|---|---|---|
| Dépendance externe | Aucune : bibliothèque `altcha` (npm/Maven), défi généré par notre serveur | Script `challenges.cloudflare.com` dans le navigateur + appel serveur à `siteverify` |
| Clé à créer | Une clé HMAC secrète, générée par nous (variable d'environnement) | Un site Cloudflare : clé de site (front) + clé secrète (back) |
| Fonctionne hors ligne / en local | Oui | Non (le navigateur et le serveur doivent joindre Cloudflare) |
| Données envoyées à un tiers | Aucune | Adresse IP et empreinte du navigateur envoyées à Cloudflare (à mentionner dans la politique de confidentialité) |
| Conformité « tout en local » du cahier des charges | Conforme | Non conforme pour cette fonction (le cahier vise surtout les documents, à confirmer avec l'encadrant) |
| Travail restant | Back : `GET /api/captcha/challenge` + vérification de la solution (≈ ½ jour) | Front : composant Turnstile + `siteKey` dans `environment` (≈ ½ jour) |

**À décider par l'équipe (Adem, Brahim)**. En attendant, en développement, le front envoie `dev-token` (captcha
`provider: 'dev'`) et le back accepte tout jeton avec la clé secrète de test Cloudflare
`TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` : le formulaire fonctionne.

### Nouveaux écarts relevés à la fusion
- **Secrets** : `application.properties` lit désormais `DB_PASSWORD`, `JWT_SECRET`, `CIN_KEY` et `TURNSTILE_SECRET_KEY`
  dans l'environnement (plus aucune valeur commitée). Chacun doit les définir avant `./mvnw spring-boot:run` (`CIN_KEY` : exactement 32 caractères ASCII).
- **`.gitignore`** (Brahim) ignore `**/application.properties`, mais le fichier est déjà suivi : la règle n'a pas d'effet
  sur lui et prête à confusion. Proposition : garder le fichier suivi (sans secrets) et retirer cette ligne.
- **401 au lieu de 404** : toute route inconnue non publique répond 401 (`anyRequest().authenticated()`).
- **`GET /api/moderateur/events/{id}` répond 500** pour un identifiant inconnu (Brahim) : renvoyer 404. Le front
  contourne en lisant la fiche dans la liste.
- **Documents** (Brahim) : `GET /api/documents/{id}/download` est en `permitAll()` ; la visibilité doit être vérifiée
  côté serveur et couverte par un test bloquant « zéro fuite ». Détails et endpoints manquants : B-6.

---

## Iheb : membres

### I-1. Doctorants et mastériens · P2 — **en grande partie fait**
Branché : listes publiques, fiches, administration (liste, création, modification, soutenance par `PUT` partiel,
suppression), export CSV, statut de validation. Reste :
- `DELETE /api/admin/{doctorants|masteriens}/{id}` **supprime** la fiche alors que l'écran annonce un **archivage** :
  prévoir un statut archivé (la fiche ne doit pas disparaître du rapport des années passées) ;
- **photo** : le back n'accepte qu'une adresse `photoUrl` ; il manque `POST …/{id}/photo` (multipart `photo`) ;
- **e-mail** des doctorants et mastériens : absent des DTO (champ du formulaire non enregistré) ;
- **établissement** dans les DTO publics (`DoctorantPublicDto`, `MasterienPublicDto`) : absent, la fiche publique ne
  l'affiche pas ; `dateInscription` absente pour les mastériens ;
- fiche publique par identifiant : `GET /api/public/doctorants/{id}` (aujourd'hui le front cherche dans la liste) ;
- publications et documents d'un étudiant : `GET /api/public/{doctorants|masteriens}/{id}/publications|documents` ;
- `MembreSimpleDto.nomComplet` ne sépare pas nom et prénom : renvoyer `nom`, `prenom` (et `photoUrl`, `grade` pour
  les encadrants affichés sur la fiche).

### I-2. Cadres équivalents assistant · P2 — **en grande partie fait**
Branché sur `/api/admin/cadres`. Reste : `POST /api/admin/cadres/{id}/photo` (multipart), e-mail et axe (absents du
DTO), et un moyen de **réactiver** un cadre archivé (un `PUT` avec `dateSortie: null` ne l'efface pas). Le statut
« Archivé » du front correspond à une date de sortie renseignée.

### I-3. Axes de recherche et chercheurs publics · P2 — **en partie fait**
Branché : `/api/public/axes` et `/{id}` (nom, description, responsables, membres) ; les compteurs de doctorants et de
mastériens sont calculés à partir des listes publiques. Reste :
- compteurs de **publications et projets par axe** (masqués aujourd'hui) et `GET /api/public/axes/{id}/publications`,
  `/projets`, `/actualites`, `/partenaires` ;
- champs éditoriaux de la page d'un axe (acronyme, images, galerie, sous-thèmes, phrase forte, présentation) et
  `PUT /api/admin/axes/{id}` : l'écran d'édition reste sur données fictives ;
- **chercheurs** : `GET /api/public/chercheurs/{id}/publications`, `/projets`, `/co-auteurs` (onglets affichés
  « indisponibles ») ; le lien fiche chercheur ↔ publications n'existe pas dans les DTO ;
- **directeur** : parcours, citation, signature et portrait ne sont pas gérés ; le mot du directeur est enregistré par
  `PUT /api/admin/chercheurs/{id}` (`directeur`, `motDuDirecteur`, `telephone`).

---

## Ahmed : publications

### A-1. Motif de rejet · P1
L'interface rend le motif obligatoire et envoie `{ "statut": "REJETEE", "motif": "…" }` à
`PATCH /api/admin/publications/{id}/statut`. Pour l'instant, le back ignore `motif`. Il faut :
- ajouter `motif` à `ChangerStatutRequest` (obligatoire si `REJETEE`, 10 caractères minimum) ;
- renvoyer le motif dans `PublicationResponse.motifRejet` : il est affiché à l'auteur dans « Mes
  publications ».

### A-2. Détails de publication (assistant en 6 étapes) · P1
`POST /api/publications` et `PUT /api/publications/{id}` reçoivent toujours les champs habituels
(`titre`, `resume`, `doi`, `anneePublication`, `motsCles`, `compteId`, `fichierPdf`). Ils reçoivent en plus
une partie JSON `details`. Le back doit la lire, l'enregistrer et la renvoyer dans
`PublicationResponse.details` :
```json
{ "type": "REVUE",
  "journal": "IEEE Transactions on Medical Imaging", "volume": "42", "numero": "3", "pages": "512–528",
  "quartile": "Q1", "facteurImpact": "10,6", "indexation": ["Scopus", "Web of Science"],
  "conference": "", "lieu": "", "pays": "", "dateDebut": "", "dateFin": "", "rangCore": "",
  "ouvrage": "", "editeur": "", "isbn": "", "institution": "", "numeroRapport": "",
  "auteurs": [
    { "key": "i-leila-haddad", "interne": true, "ref": "leila-haddad", "prenom": "Leïla", "nom": "Haddad", "etablissement": "LIMTIC", "photoUrl": null },
    { "key": "e-1731", "interne": false, "ref": null, "prenom": "Jean", "nom": "Martin", "etablissement": "Université de Lyon", "photoUrl": null } ],
  "axes": [1, 3],
  "visibilite": "PUBLIC" }
```
- `type` : `REVUE | CONFERENCE_INTERNATIONALE | CONFERENCE_NATIONALE | CHAPITRE | RAPPORT_TECHNIQUE` ;
- `visibilite` : `PUBLIC | RESUME | INTERNE | PRIVE` ;
- l'ordre de `auteurs` est l'ordre de signature, et un auteur interne au moins est obligatoire.

Tant que le back ignore `details`, le graphique « Publications par année » classe tout en « Autre ou
non renseigné » et les filtres Type et Axe restent vides.

### A-3. Pré-remplissage par DOI · P3
Le bouton « Remplir avec le DOI » est masqué tant que `doiApi` vaut `false` dans les environnements.
```json
// GET /api/publications/doi?valeur=10.1109/TMI.2025.123456
{ "titre": "…", "annee": 2025, "type": "REVUE", "journal": "…", "volume": "42", "numero": "3", "pages": "512–528" }
```
L'appel peut passer par Crossref côté serveur.

### A-4. Contrôle de propriété · P1 — **Fait** (phase 1 Yassine)
`PUT` et `DELETE /api/publications/{id}` doivent refuser (403) un chercheur qui n'est pas l'auteur.
L'administrateur et le directeur restent autorisés. Côté front, « Mes publications » ne montre déjà que
les publications du compte connecté.

---

## Brahim : événements, messages, projets et actualités

### B-1. Événements · P2 — **en partie fait**
Branché sur `/api/moderateur/events`. Reste :
- ~~**rôles**~~ : **fait** (phase 1 Yassine) : `hasAnyRole('ADMIN','MODERATEUR')` sur création, modification,
  suppression et programme PDF ; un chercheur ne modifie que ses événements (403 sinon) ;
- `GET /{id}` → **404** (et non 500) pour un identifiant inconnu ;
- champs absents, masqués aujourd'hui : image de couverture, axe, `organiseParLabo` (nécessaire pour F15), galerie de
  l'événement (la galerie de `/api/moderateur/gallery` est globale), programme horaire, lien d'inscription,
  intervenants structurés (aujourd'hui un texte libre `speakers`), coordonnées GPS, publié / à la une ;
- type **SOUTENANCE** absent de `EventType` (refusé à l'enregistrement par le front) ;
- flux iCalendar `GET /api/evenements/agenda.ics` (bouton « S'abonner » masqué).

### B-2. Propositions d'événements · P2
Elles s'affichent dans « À valider » (tableau de bord et écran Événements) et dans la cloche.
```json
// GET /api/admin/evenements/propositions
[ { "id": 1, "titre": "…", "type": "ATELIER", "debut": "2026-12-01T09:30:00+01:00", "fin": "2026-12-01T12:30:00+01:00",
    "lieu": null, "proposePar": "Leïla Haddad", "soumisLe": "2026-11-18T16:02:00+01:00" } ]
// PATCH /api/admin/evenements/propositions/{id}   { "statut": "VALIDEE" | "REJETEE" | "EN_ATTENTE" }
```
`EN_ATTENTE` sert à annuler une décision (bouton « Annuler » du toast). Une proposition validée doit
créer l'événement correspondant (en brouillon).

### B-3. Messages de contact · P2 — **en partie fait**
Branché : `POST /api/contact/messages` et `/api/contact/admin/messages` (liste, marquer lu, supprimer). Reste :
- champs `telephone`, `objet`, `axe`, `pageOrigine` : le front écrit l'objet et l'axe dans `sujet`
  (« Collaboration scientifique · Vision et image ») et ajoute le téléphone à la fin du message ;
- `traite`, `archive`, `noteInterne` (+ `noteAuteur`, `noteModifieeLe`) et `PATCH /api/contact/admin/messages/{id}`
  (« marquer non lu » compris) : actions affichées comme indisponibles ;
- `GET /api/contact/admin/messages/compteurs` (le front compte à partir de la liste) ;
- **captcha** : voir « Décision à prendre » en tête de document ;
- purge automatique (`conservationMessagesMois`) et journal d'audit (Y-12).

### B-4. Projets de recherche (accueil, `/projets`, `/projets/:slug`, `/admin/projets`) · P2
Les écrans fonctionnent aujourd'hui avec `/api/moderateur/projects` et `/featured` : seuls l'intitulé, la
description, les dates, l'image, le site, `featured` et `technologies` (repris comme mots-clés) sont
affichés ; les autres champs sont masqués et filtrés côté navigateur. Passer `projectsApi: true` dans
`environment.ts` dès que les endpoints ci-dessous existent. Format complet : `src/app/models/project.model.ts`.
```json
// GET /api/projets?statut=en-cours|a-venir|termines|tous&type=&programme=&axe=&annee=&pays=&q=&tri=recents|fin|titre&page=
{ "items": [ { …ResearchProject sans "publications"… } ], "total": 8, "page": 1,
  "facettes": { "programmes": ["PRIMA"], "pays": ["Italie"], "annees": [2024], "axes": [ { "slug": "vision-image", "nom": "…" } ] } }

// GET /api/projets/{slug}   (projets publics et non archivés ; livrables publics uniquement)
{ "id": 3, "slug": "saphira", "acronyme": "SAPHIRA", "titre": "…", "description": "<p>…</p>",
  "dateDebut": "2024-06-01", "dateFin": "2027-06-01", "featured": true, "imageUrl": "…", "projectUrl": "https://…",
  "type": "INTERNATIONAL" | "BILATERAL" | "NATIONAL" | "INDUSTRIEL", "programme": "PRIMA", "referenceConvention": "PRIMA-S2-2023-0417",
  "coordinateur": { "slug": "leila-haddad", "prenom": "Leïla", "nom": "Haddad", "photoUrl": null, "role": "…", "type": "CHERCHEUR" },
  "membres": [ { …même format, "type": "CHERCHEUR" | "DOCTORANT"… } ],
  "participantsExternes": [ { "nom": "Giulia Romano", "etablissement": "Università di Bologna", "role": "Coordinatrice du consortium" } ],
  "partenaires": [ { "etablissement": "…", "pays": "Italie", "codePays": "IT", "logoUrl": "…", "role": "COORDINATEUR" | "PARTENAIRE" } ],
  "axes": [ { "slug": "…", "nom": "…" } ], "motsCles": ["…"], "objectifs": ["…"],
  "lots": [ { "id": 31, "code": "WP1", "titre": "…", "debut": "2024-06-01", "fin": "2027-06-01", "avancement": 85,
              "livrables": [ { "id": 101, "titre": "…", "echeance": "2024-12-01", "statut": "A_FAIRE" | "EN_COURS" | "EN_REVUE" | "TERMINE",
                               "avancement": 100, "responsable": { "prenom": "…", "nom": "…", "photoUrl": null },
                               "public": true, "piecesJointes": 3, "commentaires": 2 } ] } ],
  "publications": [ { …ResearcherPublication… } ], "visibilite": "PUBLIC" | "INTERNE", "suspendu": false, "archive": false }

// GET /api/projets/{slug}/lies → 3 projets (même axe, puis même programme)
// GET /api/projets/a-la-une   → mis en avant puis plus récents, 6 au plus
// GET /api/projets/stats      → { "enCours": 4, "internationaux": 4, "paysPartenaires": 9, "termines": 3 }  (null si non calculable)

// Administration
// GET /api/admin/projets, GET /api/admin/projets/{id} (tous, y compris internes, suspendus et livrables internes)
// POST /api/admin/projets, PUT /api/admin/projets/{id} : multipart, "donnees" (JSON ci-dessus, avec "publicationIds": [12, 18]
//   à la place de "publications"), "image" (facultatif), "logo_{n}" = logo du n-ième partenaire (facultatif).
//   Une adresse d'image ou de logo à null avec un fichier joint : remplacer par le fichier envoyé.
// DELETE /api/admin/projets/{id}
// POST /api/admin/projets/{id}/lots/{lotId}/livrables, PUT /api/admin/projets/{id}/livrables/{livrableId} (corps : livrable + "lotId")
// PATCH /api/admin/projets/{id}/livrables/{livrableId}   { "statut"?: "EN_REVUE", "avancement"?: 80 }   (Kanban)
// DELETE /api/admin/projets/{id}/livrables/{livrableId}
```
- statut du projet calculé à partir des dates (`suspendu` choisi dans l'administration) ; `slug` unique, proposé
  par le front à partir de l'acronyme ;
- **contrôle de propriété** : un chercheur ne lit que les projets dont il est coordinateur ou membre (`/admin/projets`
  filtré côté serveur) et ne peut modifier que ceux-là (fiche, lots, livrables) ; création, mise en avant, archivage
  et suppression réservés à l'administrateur et au directeur. Le front applique déjà ces règles à l'affichage ;
- `technologies` → `motsCles` : reprendre les données existantes (séparateurs « , » et « ; ») lors de la migration ;
- rapport d'activité (F17) : intitulé, coordinateur, type, financeur, dates et axe sont obligatoires dans le formulaire ;
- `featured` : `GET /api/moderateur/projects/featured` reste utilisé tant que `projectsApi` vaut `false` ;
- journal d'audit (`entite: PROJET`) pour chaque création, modification, déplacement de livrable, archivage et suppression ;
- logos du financement : `src/assets/funding/prima.svg` et `src/assets/funding/ue-embleme.svg` sont à fournir par
  l'équipe (fichiers officiels) ; tant qu'ils manquent, le bandeau affiche la mention seule.

---

### B-5. Actualités (accueil, `/actualites`, `/actualites/:slug`, `/admin/actualites`) · P2
Les écrans fonctionnent aujourd'hui avec `/api/moderateur/news` (`title`, `content`, `type`, `published`,
`author`, `createdAt`) : `type` sert de catégorie (« Actualité », « Annonce »), le `slug` est calculé
(`titre-{id}`), le chapeau est tiré du contenu ; l'image, l'axe, l'élément lié, la mise à la une, la
programmation et la validation sont masqués. Filtres et pagination sont appliqués dans le navigateur.
Passer `newsApi: true` dans `environment.ts` dès que les endpoints ci-dessous existent.
Format complet : `src/app/models/news.model.ts`.

**Champs à ajouter à `News`** : `slug` (unique), `chapeau` (220 caractères au plus), `imageCouverture`
(+ `alt`, obligatoire s'il y a une image, `legende`, `credit`), `categorie` (liste administrable, remplace `type`),
`axe`, `elementLie` (`type` + `ref`), `aLaUne` (une seule à la fois), `statut` (`BROUILLON`, `EN_ATTENTE`,
`PUBLIEE`, `PROGRAMMEE`, `REJETEE`, remplace `published`), `datePublication`, `motifRejet`, `updatedAt`, et
la fiche chercheur de l'auteur (`slug`, `grade`, `photoUrl`).
```json
// GET /api/actualites?categorie=&axe=&annee=&q=&page=   (public : PUBLIEE, ou PROGRAMMEE dont la date est passée ; 12 par page)
{ "items": [ { "id": 1, "slug": "prix-de-la-meilleure-communication", "titre": "…", "chapeau": "…",
               "categorie": { "slug": "distinctions", "nom": "Distinctions" },
               "axe": { "slug": "ingenierie-connaissances", "nom": "…" } | null,
               "image": { "url": "…", "alt": "…", "legende": "…" | null, "credit": "…" | null } | null,
               "auteur": { "slug": "olfa-mejri", "prenom": "Olfa", "nom": "Mejri", "grade": "MC", "photoUrl": null } | null,
               "aLaUne": false, "statut": "PUBLIEE", "datePublication": "2026-11-10T09:00:00+01:00",
               "createdAt": "…", "updatedAt": "…" | null } ],
  "total": 12, "page": 1, "taille": 12,
  "facettes": { "categories": [ { "slug": "…", "nom": "…" } ], "axes": [ { "slug": "…", "nom": "…" } ], "annees": [2026, 2025] } }

// GET /api/actualites/{slug}   (même format, avec le contenu et l'élément lié ; 404 si l'actualité n'est pas publique)
{ …, "contenu": "<p>…</p><h2>…</h2>…",
  "elementLie": { "type": "PUBLICATION" | "PROJET" | "EVENEMENT" | "CHERCHEUR", "ref": "slug ou id", "titre": "…" } | null }

// GET /api/actualites/a-la-une       → [ 4 résumés : l'actualité "aLaUne" (sinon la plus récente), puis les 3 suivantes par date ]
// GET /api/actualites/{slug}/liees   → [ 3 résumés : même catégorie ou même axe, puis les plus récentes ]
// GET /api/actualites/categories     → [ { "slug": "publications", "nom": "Publications" }, … ]  (ordre défini par l'administration)

// GET    /api/admin/actualites               → [ NewsItem complets, tous statuts ; un chercheur ne reçoit que les siens ]
// POST   /api/admin/actualites               multipart : "donnees" (JSON NewsDraft ci-dessous) + "image" (JPG, PNG, WebP, 5 Mo max)
// PUT    /api/admin/actualites/{id}          même multipart → NewsItem enregistré
// PATCH  /api/admin/actualites/{id}/une      { "aLaUne": true }  → NewsItem (retire la une des autres)
// PATCH  /api/admin/actualites/{id}/decision { "statut": "PUBLIEE" | "REJETEE", "motif": "…" }  → NewsItem
// DELETE /api/admin/actualites/{id}
{ "id": null, "titre": "…", "slug": "…", "chapeau": "…", "contenu": "<p>…</p>", "categorie": "distinctions", "axe": "",
  "elementLie": null, "image": { "url": "", "alt": "…", "legende": null, "credit": null } | null, "auteur": "olfa-mejri" | null,
  "aLaUne": false, "statut": "BROUILLON" | "EN_ATTENTE" | "PUBLIEE" | "PROGRAMMEE", "datePublication": "2026-11-26T09:00:00+01:00" | null }
```
Règles :
- **accès administrateur** : aujourd'hui refusé sur `/api/moderateur/news` (Y-3) ; les nouvelles routes acceptent
  `ADMIN`, le directeur et `MODERATEUR` ;
- **contrôle de propriété** (Y-5) : un chercheur ne lit, ne modifie et ne supprime que ses actualités (403 sinon) ; ses
  créations, et ses modifications d'une actualité publiée, passent en `EN_ATTENTE` ; il ne peut ni programmer, ni mettre
  à la une, ni valider ; `auteur` est ignoré pour lui (compte connecté) ;
- `REJETEE` exige un `motif`, affiché à l'auteur dans le formulaire ; une validation publie immédiatement ;
- `slug` : généré à partir du titre s'il est vide, rendu unique (`-2`, `-3`…) ; un ancien slug devrait rediriger (301) ;
- `PROGRAMMEE` : `datePublication` future obligatoire ; publication automatique à l'échéance (ou filtre à la lecture) ;
- `contenu` : le front nettoie par liste blanche (`p`, `br`, `h2`, `h3`, `strong`, `em`, `ul`, `ol`, `li`, `a[href]`,
  `blockquote`, `figure`, `figcaption`, `img[src, alt]`) ; le back doit refaire ce nettoyage ;
- chaque création, modification, mise à la une, validation, rejet et suppression crée une entrée du journal
  (`entite: ACTUALITE`, avec `motif` pour un rejet) ;
- `og:image` : l'URL de l'image doit être absolue (ou servie sous l'origine du site) pour le partage ;
- améliorations possibles : compter les lectures (`GET /api/actualites/plus-lues`) pour un bloc « Les plus lues », et
  l'inscription à une lettre d'information ; ni l'un ni l'autre ne sont affichés tant que le back ne les gère pas.

### B-6. Documents PDF (`/admin/documents`, téléversement, vérification, visibilité) · P1 (sécurité) / P2
Écrans branchés sur l'API réelle de Brahim : `POST /api/documents/upload`, `GET /api/documents`, `GET /{id}`,
`/{id}/historique`, `/{id}/pages`, `/{id}/download`, `PUT /{id}/publier`, `/{id}/retirer`, `/{id}/visibilite`,
`PUT|DELETE /{id}/publication…` et `GET /api/search/{id}/similar`. Le PDF n'est jamais proposé en lien direct : le front
le télécharge avec le JWT (aperçu pdf.js, vignettes, bouton « Télécharger »).

**Sécurité, bloquant (P1)**
- `GET /api/documents/{id}/download` est en `permitAll()` dans `SecurityConfig`. Le contrôleur vérifie aujourd'hui
  `PUBLIE` + `PUBLIC` + embargo échu, sinon rôle gestionnaire. À faire : **test d'intégration « zéro fuite »**, bloquant en
  CI, qui croise statut × visibilité × embargo × (anonyme, membre connecté, chercheur, administrateur) sur `/download`,
  `/pages`, `/references`, `/search`, `/search/hybrid`, `/search/autocomplete`, `/search/{id}/similar` et `/themes`.
- `PRIVE` est annoncé « administrateurs et auteurs » : tout `ROLE_MODERATEUR` (chaque chercheur) peut pourtant lire,
  télécharger, publier ou retirer n'importe quel document. Appliquer le contrôle de propriété (Y-5) aux documents.
- `INTERNE` (« membres connectés du laboratoire ») : aucun endpoint ne le gère ; un membre connecté non gestionnaire est
  refusé partout. Préciser qui est « membre » et l'appliquer à `/download` et à la recherche.
- Les messages des `ResponseStatusException` ne sont pas renvoyés (pas de `server.error.include-message`, pas de
  gestionnaire) : le front affiche « Fichier refusé par le serveur » au lieu de « PDF protégé par mot de passe ».

**Endpoints manquants (P2)**
- `PUT /api/documents/{id}` : métadonnées corrigées `{ titre, auteurs, annee, doi, langue, resumeFr, resumeEn, motsCles }`
  (`auteurs` et `motsCles` séparés par « ; »), renvoie `DocumentResponseDto`, ligne d'historique `METADONNEES_MODIFIEES`
  avec les champs changés, réindexation si le document est publié. **Front** : `documentsMetadataApi` ; tant qu'il vaut
  `false`, « Enregistrer le brouillon » affiche « Enregistrement des corrections bientôt disponible » (aucune fausse
  sauvegarde) et la publication utilise les métadonnées extraites (le bouton « Publier » le signale).
- `POST /api/documents/{id}/retraiter` : depuis `ECHEC` (et `A_VERIFIER`), retour à `TELEVERSE` puis `traiterAsync`.
  **Front** : `documentsReprocessApi` ; bouton « Relancer le traitement » désactivé avec infobulle en attendant.
- `DELETE /api/documents/{id}` : fichier physique, pages, passages et références ; administrateur, avec ligne d'audit.
- `GET /api/documents?page=&size=&statut=&visibilite=&annee=&langue=&publicationLiee=&q=&tri=` → `{ items, total }`
  avec un DTO allégé (sans `historique`), et `GET /api/documents/compteurs` → `{ A_VERIFIER, ECHEC, EN_TRAITEMENT }`
  pour la pastille du menu. Le front pagine et filtre côté navigateur en attendant.
- Republier : `publier()` n'accepte que `A_VERIFIER`, un document `RETIRE` ne peut plus être republié (entrée de menu
  « Republier » désactivée avec explication). Autoriser `RETIRE → PUBLIE`.
- Doublons probables : `/search/{id}/similar` ne compare que des documents `PUBLIE` + `PUBLIC` (source **et** résultats),
  il renvoie donc toujours `[]` pour un document qui vient d'être téléversé. Prévoir une variante gestionnaire
  (`GET /api/documents/{id}/similaires`, tous statuts). Le front affiche « Doublon probable » si `distance ≤ 0,08`. Les
  doublons exacts sont déjà refusés (SHA-256, 409) : affichés « Ce PDF est déjà dans la plateforme ».

**Données à ajouter (P3)**
- Historique : l'auteur de chaque action n'est pas enregistré (`DocumentHistorique` sans compte) ; l'écran l'indique.
- Raison d'un échec : seulement dans `historique.details` (« Erreur pendant le traitement : … ») ; ajouter `raisonEchec`.
- Indicateur de confiance par champ extrait (`{ champ: { source, confiance: SURE | A_VERIFIER } }`) : le front
  n'affiche les points vert/ambre que si le back les fournit.
- Publication en un appel : `PUT /{id}/publier` avec `{ visibilite, dateFinEmbargo, droitsConfirmes }` (aujourd'hui deux
  appels non atomiques : `/visibilite` puis `/publier`) ; conserver `droitsConfirmes`, le compte et la date (traçabilité
  de la case « Je confirme avoir le droit de diffuser ce document »).
- Embargo : le back cache un document `PUBLIC` ou `PUBLIC_RESUME_SEUL` jusqu'à `dateFinEmbargo`. Le front présente donc
  « Privé + date de fin d'embargo » et envoie la visibilité visée accompagnée de la date : à confirmer avec Brahim.
  `dateFinEmbargo` est un `LocalDateTime` sans fuseau (heure du serveur).

## Yassine : comptes, rôles, sécurité, statistiques, audit

### Y-1. Hash des mots de passe renvoyé par `GET /api/admin/comptes` · P1 (sécurité) — **Fait**
`/api/admin/comptes*` et `GET /api/compte/moi` renvoient le DTO ci-dessous. En plus, `Compte` n'est plus jamais
sérialisé avec `motDePasse`/`password` (ce qui corrigeait aussi `GET /api/moderateur/news`, public, qui exposait le
hash de l'auteur, et `chercheur.compte`).
L'entité `Compte` est sérialisée telle quelle, y compris `motDePasse`, et c'est aussi le cas dans
`GET /api/admin/chercheurs` (`chercheur.compte`). Le front écarte déjà ce champ à la réception
(`toCompte`), mais il traverse toujours le réseau. Il faut renvoyer un DTO :
```json
{ "id": 4, "nom": "Haddad", "prenom": "Leïla", "email": "l.haddad@isi.utm.tn",
  "role": "ROLE_MODERATEUR", "actif": true, "dateCreation": "2025-10-02T09:14:00" }
```

### Y-2. `POST/DELETE /api/moderateur/home/content` sans `@PreAuthorize` · P1 (sécurité) — **Fait** (administrateur et directeur)
N'importe quel compte connecté peut modifier la page d'accueil. Il faut ajouter
`@PreAuthorize("hasRole('ADMIN')")`. Côté front, l'écran est déjà réservé à l'administrateur.

### Y-3. Administrateur refusé sur Actualités et Projets · P1 — **Fait**
Le message « Action temporairement réservée aux chercheurs » peut être retiré côté front.
`/api/moderateur/news` et `/api/moderateur/projects` (POST, PUT, DELETE) exigent
`hasRole('MODERATEUR')`. Il faut passer à `hasAnyRole('ADMIN','MODERATEUR')`. En attendant, ces écrans
affichent : « Action temporairement réservée aux chercheurs : correction en cours côté serveur. »

### Y-4. `PUT /api/admin/comptes/{id}` manquant · P2 — **Fait**
Réponse : `CompteDto` ; 400 (champs invalides, `erreurs`), 404, 409 (e-mail déjà pris), 403 (compte du directeur).
Un changement d'e-mail invalide les sessions du compte. Les champs peuvent passer en écriture côté front.
Aujourd'hui, le rôle et l'activation passent par `PATCH …/role` et `PATCH …/activer`. Le nom, le prénom
et l'e-mail sont en lecture seule (« Bientôt disponible »).
```json
{ "nom": "Haddad", "prenom": "Leïla", "email": "l.haddad@isi.utm.tn" }
```

### Y-5. Contrôle de propriété des contenus · P1 — **Fait** (publications, actualités, projets, événements)
`Project.auteurId` est renseigné à la création ; les projets antérieurs (sans auteur) ne sont modifiables que par
l'administration. Reste : propositions d'événements (B-2, endpoint absent).
Un chercheur ne doit modifier ou supprimer que ses propres actualités, projets et propositions
d'événements. Le front filtre à l'affichage, mais c'est au back de refuser (403).
`Project` n'a pas d'auteur : il faut ajouter `auteurId` pour que « Mes projets » puisse filtrer.

### Y-6. `ROLE_DIRECTEUR` · P2 — **Fait** (voir « Phase 1 Yassine » en tête ; la page d'accueil et les comptes
restent ouverts au directeur, qui a tous les droits de l'administrateur)
Aujourd'hui, le directeur est reconnu en comparant l'e-mail de son compte à celui de sa fiche
(`AdminAccess.isDirector()`, seul endroit à changer). Il faut ajouter `ROLE_DIRECTEUR` à l'enum `Role` et
l'autoriser partout où `ADMIN` l'est, sauf sur la page d'accueil et la gestion des comptes
administrateurs.

### Y-7. Journal d'audit (lecture seule) · P2 — **Fait** (voir « Phase 6 Yassine » en tête)
L'écran `/admin/journal` est livré et utilise des données fictives (`src/app/mocks/audit.mock.ts`). Format
complet : `src/app/models/audit.model.ts`.
```json
// GET /api/admin/audit?q=&action=&type=&utilisateur=&role=&element=&du=&au=&tri=-date&page=0&taille=10
{ "items": [AuditEntry], "total": 128, "page": 0, "taille": 10 }

// AuditEntry
{ "id": 4012, "uid": "2fd472f9-dc97-48cc-aaf5-021fe22794fe", "action": "MODIFICATION", "entite": "DOCTORANT",
  "libelle": "Meriem Toumi", "entiteId": 31, "auteur": "Salma Riahi", "email": "s.riahi@isi.utm.tn",
  "photoUrl": null, "role": "ADMIN", "origine": "BACK_OFFICE", "date": "2026-11-19T10:12:00+01:00",
  "motif": null, "fichier": null, "lignes": null,
  "ip": "196.203.12.4", "navigateur": "Firefox 132", "systeme": "Windows 11" }

// GET /api/admin/audit/{id} → AuditEntry + état avant / après (clés = noms des champs des formulaires)
{ "...": "…", "dateAvant": "2026-10-14T10:22:00+01:00",
  "avant": { "email": "m.toumi@exemple.tn", "cin": "•••• 0412", "anneeThese": 2, "manuscrit": { "nom": "v1.pdf", "taille": 2340000 } },
  "apres": { "email": "m.toumi@etu.exemple.tn", "cin": "•••• 0418", "anneeThese": 3, "manuscrit": { "nom": "v2.pdf", "taille": 2910000 } } }

// GET /api/admin/audit/utilisateurs → [ { "email": "…", "nom": "Salma Riahi", "role": "ADMIN" } ]
// GET /api/admin/audit/export?(mêmes filtres) → text/csv
// GET /api/admin/audit/recent?limite=5 → AuditEntry[] (déjà utilisé par le tableau de bord)
```
- `action` : `CREATION | MODIFICATION | SUPPRESSION | VALIDATION | REJET | CONNEXION | EXPORT | TELECHARGEMENT | IMPORT | RAPPORT` ;
- `entite` : `CHERCHEUR | DOCTORANT | MASTERIEN | CADRE | PUBLICATION | EVENEMENT | PROJET | AXE | COMPTE | RAPPORT | PARAMETRES | ACTUALITE` ;
- `origine` : `BACK_OFFICE | IMPORT | SYSTEME` ; `role` : `ADMIN | DIRECTEUR | CHERCHEUR | SYSTEME` ;
- `du` / `au` : bornes incluses, date `AAAA-MM-JJ` (jour à Tunis) ou date-heure ISO (raccourcis « Dernières 24 h »…) ;
  `element` : `TYPE:id` (ou `TYPE:libellé` pour un élément supprimé) ; `utilisateur` : e-mail, `systeme` pour les tâches planifiées ;
- **sécurité** : lecture seule (aucun `PUT`/`DELETE`), accès `ADMIN` et directeur ; `ip`, `navigateur` et
  `systeme` envoyés **uniquement** à l'administrateur ; CIN masqué côté serveur (« •••• 1234 ») dans `avant`/`apres` ;
  aucun mot de passe ni jeton journalisé (le front filtre aussi toute clé `motDePasse`/`password`) ;
- `entiteId` à `null` quand l'élément n'existe plus (le nom n'est alors plus cliquable).

### Y-8. Pagination `?page=&size=` · P3
Le `data-table` gère déjà le mode serveur (`[total]`) : il suffira de brancher ce format, sans changer
les écrans.
```json
// GET /api/admin/chercheurs?page=0&size=25&sort=nom,asc&q=…
{ "content": [ … ], "totalElements": 132, "page": 0, "size": 25 }
```

### Y-9. Recherche globale (Ctrl+K) · P3
La recherche filtre aujourd'hui côté front les listes déjà chargées.
```json
// GET /api/admin/recherche?q=haddad&limite=5
{ "membres": [ { "id": 4, "type": "CHERCHEUR", "libelle": "Leïla Haddad", "detail": "ISI" } ],
  "publications": [ { "id": 31, "libelle": "…", "detail": "2025 · Leïla Haddad" } ],
  "evenements": [ { "id": 7, "libelle": "…", "detail": "2026-12-03" } ] }
```

### Y-10. Notifications · P3
```json
// GET /api/admin/notifications
{ "publicationsEnAttente": 3, "propositionsEvenements": 2, "messagesNonLus": 5 }
```

### Y-11. Statistiques du tableau de bord · P3
Aujourd'hui, ces chiffres sont calculés côté front à partir des listes complètes.
```json
// GET /api/admin/statistiques   (pour un chercheur : GET /api/compte/moi/statistiques)
{ "publicationsValidees": 214, "publicationsEnAttente": 3, "chercheursActifs": 41, "doctorantsEnCours": 37,
  "parAnnee": [ { "annee": 2025, "REVUE": 22, "CONFERENCE": 31, "CHAPITRE": 4, "AUTRE": 2 } ],
  "parAxe": [ { "axeId": 1, "nom": "Données et systèmes intelligents", "publications": 64 } ] }
```

### Y-12. Messages de contact · P2
Remplacé par B-3 (boîte de réception `/admin/messages`), qui reprend `GET /api/admin/messages` et
`PATCH /api/admin/messages/{id}` en les complétant. Côté Yassine : l'entrée du journal d'audit
(`entite: MESSAGE`) pour chaque action sur un message — **fait** (lecture, suppression ; phase 6).

### Y-13. Import de données (assistant `/admin/import`) · P2
Yassine : socle, tâches, journal et import du rapport d'activité. Iheb : règles des membres (doctorants,
mastériens, chercheurs, cadres). Format complet : `src/app/models/import.model.ts`. Ces endpoints remplacent
`POST /api/admin/{doctorants|masteriens}/import` (I-1), qui n'est plus appelé.

Le fichier est lu dans le navigateur (aperçu) ; le serveur reçoit des lignes déjà associées et normalisées
(dates `AAAA-MM-JJ`, listes séparées par « | », CIN sans espace) et fait la validation finale.
```json
// POST /api/import/{type}/verification  (type : chercheurs | doctorants | masteriens | cadres | publications | evenements | projets | rapport)
{ "fichier": "doctorants-2025.csv", "mettreAJour": false,
  "tableaux": [ { "type": "doctorants", "feuille": null,
                  "associations": { "nomComplet": "Nom et prénom", "email": "Email", "dateInscription": "Date d'inscription" },
                  "lignes": [ { "ligne": 2, "valeurs": { "prenom": "Meriem", "nom": "Toumi", "email": "m.toumi@exemple.tn",
                                "cin": "01234567", "directeurs": "Leïla Haddad", "dateInscription": "2024-10-15" } } ] } ] }
// → réponse
{ "lignesLues": 12, "pretes": 6, "avertissements": 1, "erreurs": 5,
  "problemes": [ { "type": "doctorants", "ligne": 6, "champ": "directeurs", "valeur": "Mohamed Inconnu", "niveau": "ERREUR",
                   "message": "Directeur introuvable : vérifiez le nom, « Mohamed Inconnu » ne correspond à aucun chercheur du laboratoire." } ] }

// POST /api/import/{type}  (même corps + "lignesIgnorees": [ { "type": "doctorants", "ligne": 4 } ]) → { "tacheId": "t-8f2c" }
// GET /api/import/taches/{id}
{ "id": "t-8f2c", "statut": "EN_COURS", "progression": 40, "traitees": 12, "total": 30, "compteRendu": null }
// … puis "statut": "TERMINEE", "compteRendu":
{ "importId": 310, "creees": 25, "misesAJour": 3, "rejetees": 2,
  "rejets": [ { "type": "doctorants", "ligne": 4, "message": "CIN invalide : 8 chiffres attendus." } ],
  "statutFiches": "VALIDE", "annulableJusqua": "2026-11-21T10:23:00+01:00" }

// DELETE /api/import/{importId} → 204 (supprime les fiches créées par cet import, possible pendant 24 h)
```
- contrôles serveur attendus : champs obligatoires, CIN à 8 chiffres, e-mail, dates réelles, doublons dans le
  fichier et avec la base (même CIN ou même e-mail ; même DOI pour une publication), encadrants et auteurs
  retrouvés parmi les chercheurs, date de soutenance postérieure à l'inscription ;
- statut des fiches créées : `VALIDE` pour l'administration et le directeur, `BROUILLON` pour un chercheur
  (qui ne peut importer que des publications) ;
- chaque fiche créée garde son `importId`, renvoyé dans les listes d'administration : le bouton « Voir les fiches
  importées » ouvre le tableau avec `?import=310` et filtre sur ce champ ;
- chaque import, et chaque annulation, crée une entrée du journal (`action: IMPORT`, `origine: IMPORT`, `fichier`, `lignes`) ;
- `GET /api/import/{type}/modele` n'est pas nécessaire : les modèles sont générés par le front à partir des champs
  déclarés dans `src/app/admin/core/entity-fields.ts`. `POST …/analyse` n'est pas utilisé non plus (lecture côté navigateur).

### Y-14. Paramètres du site (`/admin/parametres`) · P2
L'écran Paramètres (onglets Général, Coordonnées, Réseaux sociaux, Référencement, Direction, Mon compte)
remplace l'ancien écran Coordonnées et la page Profil. Le site public lit ces valeurs au démarrage
(navbar, pied de page, page Contact, favicon, balises meta) ; sans réponse, il garde des valeurs par
défaut. Format complet : `src/app/models/site-settings.model.ts`.
```json
// GET /api/parametres   (public, sans authentification ; chaque groupe est facultatif)
{ "identite": { "nom": "Laboratoire d'Informatique…", "acronyme": "LIMTIC", "etablissement": "ISI",
                "universite": "Université de Tunis El Manar", "presentation": "…" },
  "logos": { "clair": "/fichiers/logo-clair.svg", "sombre": "/fichiers/logo-sombre.svg", "favicon": "/fichiers/favicon.png" },
  "contact": { …même format que GET /api/parametres/contact… },
  "seo": { "titre": "LIMTIC", "description": "…", "motsCles": ["informatique", "imagerie"], "image": "/fichiers/partage.jpg" },
  "conservationMessagesMois": 12 }

// PUT /api/admin/parametres/identite   (corps : l'objet "identite")
// PUT /api/admin/parametres/seo        (corps : l'objet "seo")
// POST /api/admin/parametres/fichiers/{logo-clair|logo-sombre|favicon|partage}   (multipart, champ "fichier") → { "url": "…" }
// DELETE /api/admin/parametres/fichiers/{logo-clair|logo-sombre|favicon|partage} → 204
```
- `PUT /api/admin/parametres/contact` (existant) reçoit des champs en plus, aujourd'hui ignorés :
  `fax`, `codePostal`, `ville`, `pays`, `horaires`, `reseaux.scholar`, `reseaux.researchgate`, et
  `reseauxMasques` (clés des réseaux renseignés mais masqués sur le site). Ils doivent être enregistrés
  et renvoyés par `GET /api/parametres/contact` ;
- tant que `GET /api/parametres` n'existe pas, le front se rabat sur `GET /api/parametres/contact` ;
- fichiers, mêmes limites que le front (à revérifier côté serveur) : logos en SVG ou PNG, 2 Mo ; favicon
  en PNG ou ICO, 512 Ko ; image de partage en JPEG ou PNG, 2 Mo (1200 × 630 conseillé). Le serveur doit
  nettoyer les SVG (scripts, attributs `on*`) avant de les servir ;
- réservé à l'administrateur et au directeur ; chaque modification crée une entrée du journal
  (`entite: PARAMETRES`, avec le groupe modifié) ;
- Mon compte : `PUT /api/compte/moi` (prénom, nom, e-mail) et `PUT /api/compte/moi/mot-de-passe` sont
  déjà appelés. Photo et téléphone ne sont pas affichés tant que le back ne les gère pas. Double
  authentification et alertes de connexion : améliorations possibles (P3), aucun interrupteur factice côté front.

### Y-15. Présentation du laboratoire (`/laboratoire`, bloc « À propos », organigramme) · P2
Contenu saisi dans l'onglet « Le laboratoire » des paramètres. Tant que l'endpoint n'existe pas, la page et le
bloc de l'accueil n'affichent que l'en-tête, les chiffres et l'équipe de direction (sections vides masquées).
Format complet : `src/app/models/lab.model.ts`.
```json
// GET /api/laboratoire/presentation   (public ; seuls les témoignages avec "accord": true)
{ "introduction": "…",
  "sections": {
    "mission":  { "titre": "Notre mission", "texte": "…", "points": ["…", "…"], "photos": [ { "url": "…", "alt": "…" }, { "url": "…", "alt": "…" } ] },
    "vision":   { …même format… },
    "histoire": { …même format… } },
  "dates": [ { "annee": 2005, "libelle": "…" } ],
  "sousTitreFonctionnement": "…",
  "video": { "type": "YOUTUBE" | "FICHIER", "url": "https://www.youtube.com/watch?v=…", "couverture": "…" } | null,
  "photoFonctionnement": { "url": "…", "alt": "…" } | null,
  "fonctionnement": [ { "icone": "layers" | "cap" | "users" | "award" | "globe" | "book" | "flask" | "chart", "titre": "…", "texte": "…" } ],
  "temoignages": [ { "id": 1, "nom": "…", "fonction": "…", "photoUrl": null, "citation": "…", "accord": true } ] }

// GET /api/admin/laboratoire/presentation   (tous les témoignages, accord ou non)
// PUT /api/admin/laboratoire/presentation   multipart : "donnees" (JSON ci-dessus ; adresse des nouveaux fichiers à null),
//   "photo_{mission|vision|histoire}_{0|1}", "couverture", "video" (MP4), "photoFonctionnement", "temoignage_{n}" → présentation enregistrée
```
- réservé à l'administrateur et au directeur ; chaque enregistrement crée une entrée du journal (`entite: PARAMETRES`, groupe `laboratoire`) ;
- un témoignage sans `accord` n'est **jamais** renvoyé par l'endpoint public ;
- `GET /api/laboratoire/temoignages` n'est pas nécessaire : les témoignages publiés sont dans la présentation ;
- organigramme : construit côté front à partir de `GET /api/axes` (responsables), `GET /api/chercheurs` (axes des membres),
  `GET /api/doctorants` (axe, statut) et `GET /api/laboratoire/directeur`. `GET /api/laboratoire/organigramme` serait
  utile seulement pour un **directeur adjoint** (champ absent aujourd'hui : `{ "directeurAdjoint": { "slug": "…", "fonction": "…" } | null }`) ;
- logos des tutelles (ISI, Université de Tunis El Manar) : aujourd'hui dans `src/app/data/partners.ts` ; à ajouter aux
  paramètres généraux (`logos.tutelles[]`) pour que le pied de page ne lise plus que `SiteSettingsService` ;
- amélioration possible : inscription à une lettre d'information (pied de page), non affichée tant que le back ne la gère pas.

### Y-16. Pages légales (`/confidentialite`, `/mentions-legales`, Paramètres › Pages légales) · P2
Contenu géré depuis l'onglet « Pages légales » des paramètres. Tant que ces endpoints n'existent pas, les pages publiques
affichent le texte d'attente (« Cette page est en cours de rédaction… ») : aucun texte non validé n'est publié.
Brouillons de départ : `src/app/legal/legal-drafts.ts` ; format complet : `src/app/models/legal.model.ts`.
```json
// GET /api/pages-legales/{code}            code : "confidentialite" | "mentions-legales" (public)
{ "page": { "code": "confidentialite", "titre": "Politique de confidentialité", "introduction": "…",
            "enBref": [ { "icone": "ban" | "check" | "eyeOff" | "trash" | "shield" | "lock" | "user" | "building" | "file" | "globe" | "mail" | "info", "texte": "…" } ],
            "contenu": "<h2>…</h2><p>…</p><p>[[donnees]]</p>…", "statut": "BROUILLON" | "PUBLIEE",
            "dateMiseAJour": "2026-11-21T10:00:00+01:00" | null,
            "versions": [ { "date": "…", "resume": "…", "auteur": "…" } ] },
  "complements": { "hebergeur": "…" | null, "declarationInpdp": "…" | null,
                   "durees": { "comptes": "…" | null, "membres": "…" | null, "journal": "…" | null } } }

// GET /api/admin/pages-legales/{code}      même format, contenu complet quel que soit le statut
// PUT /api/admin/pages-legales/{code}      { "introduction": "…", "enBref": [ … ], "contenu": "<…>", "statut": "BROUILLON" | "PUBLIEE", "resume": "…" } → page
// PUT /api/admin/pages-legales/complements { "hebergeur": …, "declarationInpdp": …, "durees": { … } } → complements
```
- l'endpoint public ne renvoie **jamais** le contenu, l'introduction ni les points « En bref » d'une page au statut
  `BROUILLON` (chaînes vides) ;
- à la publication (`statut: PUBLIEE`), le serveur fixe `dateMiseAJour` et ajoute `{ date, resume, auteur }` en tête de
  `versions` ; `resume` est obligatoire dans ce cas ;
- `contenu` : même liste blanche que les actualités (B-5), plus les liens relatifs au site (`/credits`) ; les marqueurs
  `[[…]]` sont remplacés côté front ;
- réservé à l'administrateur et au directeur ; chaque enregistrement crée une entrée du journal (`entite: PARAMETRES`,
  `action: VALIDATION` à la publication, `MODIFICATION` sinon, `motif` = résumé) ;
- à compléter par le laboratoire : hébergeur, déclaration INPDP, durées de conservation des comptes, des fiches des
  membres et du journal d'audit ;
- `conservationMessagesMois` (paramètres, durée de conservation des messages de contact) n'est modifiable dans aucun
  écran : l'ajouter à `PUT /api/admin/parametres/contact`, et appliquer la suppression automatique à l'échéance ;
- formulaire de contact : nouvel objet `donnees-personnelles` (« Données personnelles », lien « Nous écrire » de la
  politique de confidentialité) à accepter par `POST /api/contact`.

### Y-17. Rapport d'activité : campagnes, avancement, récapitulatif (`/admin/rapport`) · P2
Tableau de bord du rapport annuel (Partie 2 du cahier des charges). Tant que ces endpoints n'existent pas
(`reportApi: false`), l'écran affiche « Le suivi de la campagne n'est pas encore disponible » et seulement un
récapitulatif provisoire calculé dans le navigateur (`src/app/report/report-rules.ts`). Format complet :
`src/app/models/report.model.ts`. Rubriques F1 à F18 : `src/app/report/report-sections.ts`.
```json
// GET  /api/report/campaigns
[ { "annee": 2026, "statut": "PREPARATION" | "SAISIE" | "REVUE" | "CLOTUREE",
    "ouverture": "2026-10-05" | null, "finSaisie": "2026-12-03" | null, "arreteBudget": "2026-10-31" | null,
    "cloture": "2027-01-20" | null, "verrouillee": false } ]
// POST /api/report/campaigns                         { "annee": 2027 }  → campagne au statut PREPARATION
// PATCH /api/report/campaigns/{year}/status          { "statut": "SAISIE" | "REVUE" | "CLOTUREE", "motif": "…" | null }  → campagne

// GET  /api/report/{year}/progress    (une entrée par rubrique ; « mesLignes » : lignes du compte connecté)
{ "annee": 2026, "sections": [ { "code": "F4", "total": 21, "validees": 14, "soumises": 4, "brouillons": 2, "rejetees": 1,
    "neant": false, "responsable": { "nom": "Hichem Trabelsi", "slug": "hichem-trabelsi" } | null, "mesLignes": 3,
    "miseAJour": "2026-11-20T10:12:00Z" | null } ] }
// GET  /api/report/{year}/checks      { "bloquants": 5, "avertissements": 8 }
// GET  /api/report/{year}/activity    [ { "semaine": 1, "debut": "2026-10-05", "saisies": 12, "validations": 7 } ]
// GET  /api/report/{year}/summary
{ "annee": 2026, "source": "serveur",
  "valeurs":   { "corpsA": 5, "corpsB": 7, "doctorants": 14, "cadres": 5, "masteriens": 8, "publications": 0, "chapitres": 0,
                 "theses": 2, "masteres": 3, "seminaires": 6, "conventions": 0, "projets": 0 },
  "precedent": { …mêmes clés pour l'année précédente (rapport clôturé ou importé)… } | null }
// GET  /api/report/{year}/tasks?role=admin|chercheur
[ { "id": "…", "tab": "mes-rubriques" | "a-valider" | "controles" | "rejets", "section": "F4",
    "element": "Doctorant : S. Ben Ali", "etat": "BROUILLON" | "SOUMIS" | "REJETE" | "ERREUR" | "AVERTISSEMENT",
    "date": "…", "motif": "…" | null, "proprietaire": "…" | null } ]
// PATCH /api/report/{year}/sections/{code}   { "neant": true }  → progress
// POST  /api/report/{year}/reminders         { "destinataires": ["Hichem Trabelsi"], "message": "…" }  → { "envoyes": 1 }
// GET   /api/report/{year}/versions
[ { "id": 5, "nom": "Rapport d’activité 2026 (provisoire)", "nature": "PROVISOIRE" | "FINALE", "formats": ["DOCX", "PDF", "XLSX"],
    "date": "…", "auteur": "…", "etat": "PRETE" | "EN_COURS" | "ECHEC", "telechargements": 2 } ]
// GET   /api/report/{year}/events     [ { "id": "…", "type": "SAISIE" | "VALIDATION" | "REJET" | "GENERATION" | "CAMPAGNE", "libelle": "…", "auteur": "…", "date": "…" } ]
```
Règles :
- **rubrique complète** : toutes ses lignes validées, **ou** marquée « Néant » par un administrateur (aucun élément) ;
  une rubrique vide n'est jamais complète sans ce marquage ; « Néant » refusé si la rubrique contient des lignes ;
- transitions : PREPARATION → SAISIE → REVUE → CLOTUREE (administrateur ou directeur) ; CLOTUREE → REVUE seulement avec
  un **motif** (journalisé) ; une campagne clôturée est verrouillée (aucune écriture) ; les années précédentes sont en
  lecture seule ;
- **récapitulatif** : calcul de référence côté serveur, sur les **seules lignes validées**, avec les règles affichées
  dans l'infobulle de chaque chiffre (`SUMMARY_RULES` de `report-rules.ts`) :
  corps A = actifs au 31/12 de grade PR, MC ou MT ; corps B = MA, TE ou AS ; doctorants et mastériens = inscrits au plus
  tard le 31/12 et non soutenus (diplômés) avant le 1er janvier ; cadres = actifs recrutés au plus tard le 31/12 ;
  publications impactées = articles de revue indexée (classement SJR) de l'année ; chapitres de l'année ; thèses et
  mastères soutenus dans l'année ; séminaires = séminaires, journées, conférences et ateliers organisés par le
  laboratoire (soutenances exclues) ; conventions et projets en vigueur pendant l'année ;
- **contrôles bloquants** (au minimum) : rubrique vide non marquée « Néant », budget (F18) non validé ; avertissements :
  lignes soumises depuis plus de 7 jours ;
- `tasks?role=chercheur` : uniquement les lignes du compte connecté (ses publications, doctorants, projets…) et ses rejets ;
- **relances** : envoi réel des e-mails par le serveur (le front prépare la liste et le message) ;
- **génération** (Word, PDF, Excel, fiche d'activité sans CIN) : endpoints à définir avec l'écran « Rapports » ; les
  boutons « Générer » sont désactivés en attendant ;
- chaque création ou transition de campagne, marquage « Néant », validation, rejet, relance et génération crée une
  entrée du journal (`entite: RAPPORT`).

### Y-18. Rapport d'activité : écran « Campagne » (`/admin/rapport/:annee/campagne`) · P2
Pilotage du cycle de la campagne (PREPARATION → SAISIE → REVUE → CLOTUREE) et du cycle de chaque ligne F1 à F18
(BROUILLON → SOUMIS → VALIDE → VERROUILLE ; un rejet renvoie en BROUILLON avec motif, état `REJETE`). Activé avec
`reportApi: true` (mêmes conditions que Y-17). Formats complets : `src/app/models/report.model.ts` ; règles de référence
(à reproduire côté serveur) : `src/app/report/campaign-rules.ts`. Données fictives : `src/app/mocks/report-campaign.mock.ts`.
```json
// La campagne porte deux dates de plus (aussi dans GET /api/report/campaigns) :
{ "finRevue": "2026-12-18" | null, "cloturePrevue": "2027-01-15" | null }

// GET   /api/report/campaigns/{year}            → campagne + détail
{ "annee": 2026, "statut": "SAISIE", "ouverture": "…", "finSaisie": "…", "finRevue": "…", "cloturePrevue": "…",
  "arreteBudget": "2026-10-31", "cloture": null, "verrouillee": false,
  "parametres": { "ouverture": "…", "finSaisie": "…", "finRevue": "…", "cloturePrevue": "…", "arreteBudget": "…",
                  "rubriques": [ { "code": "F4", "responsable": { "nom": "Hichem Trabelsi", "slug": "hichem-trabelsi" } | null, "neant": false } ],
                  "relances": { "actives": true, "joursAvant": [7, 2] } },
  "historique": [ { "etape": "SAISIE", "date": "…", "auteur": "Leïla Haddad", "motif": null, "force": false, "compteRendu": "https://…" | null } ],
  "reunions": [ { "id": "revue", "titre": "Revue avec la direction", "date": "2026-12-10", "debut": "10:00", "fin": "12:00", "lieu": "Salle du conseil" } ],
  "relancesDisponibles": true,
  "versionFinale": { "id": 3, "date": "…" } | null }
// PATCH /api/report/campaigns/{year}/status      { "statut": "REVUE", "motif": "…" | null, "force": false }  → détail
//   (le champ s'appelle « statut » comme dans Y-17 ; « etape » accepté en alias si plus simple)
// GET   /api/report/campaigns/{year}/transition-checks
[ { "from": "SAISIE", "to": "REVUE", "mode": "toutes" | "une", "pret": false, "forcable": true,
    "conditions": [ { "key": "echeance", "label": "Échéance de saisie atteinte", "ok": false, "detail": "Fin de la saisie : 3 déc. 2026", "imperative": false } ] } ]
// PUT   /api/report/campaigns/{year}/settings    { …objet « parametres » ci-dessus… }  → détail
// POST  /api/report/campaigns/{year}/carry-over  { "apercu": true | false }
{ "source": 2025, "elements": [ { "label": "Enseignants-chercheurs toujours actifs", "nombre": 12 } ], "dejaRepris": "…" | null }
// GET   /api/report/{year}/records?mine=&etat=&rubrique=&auteur=&page=&size=
{ "items": [ { "id": "…", "section": "F13", "intitule": "Thèse : A. Trabelsi", "personne": { "nom": "…", "photoUrl": null } | null,
               "axe": "Science des données" | null, "auteur": "Hichem Trabelsi", "etat": "SOUMIS",
               "creeLe": "…", "soumisLe": "…" | null, "valideLe": "…" | null, "motif": null, "mienne": true } ],
  "total": 412, "page": 0, "size": 1000 }
// PATCH /api/report/{year}/records/{id}/status   { "etat": "SOUMIS" | "VALIDE" | "REJETE", "motif": "…" | null }  → ligne
// POST  /api/report/{year}/records/bulk-validate { "ids": ["…"] }  → { "valides": 5 }
// GET   /api/report/{year}/alerts    [ { "key": "cin", "label": "CIN manquants ou invalides", "detail": "2 doctorants, 1 cadre", "nombre": 3 } ]
// GET   /api/report/{year}/my-tasks  [ { "id": "valider-F13", "titre": "Valider 5 thèses (F13)", "detail": "…",
//                                       "etat": "FAIT" | "EN_COURS" | "A_FAIRE", "echeance": "2026-12-03" | null, "section": "F13" | null } ]
//   (distinct de GET /tasks de Y-17, qui reste la file de travail ligne par ligne)
```
Conditions de passage (`transitionChecks`) :
- **PREPARATION → SAISIE** (toutes) : ouverture, fin de saisie, fin de revue et clôture prévue renseignées ; chaque
  rubrique a un responsable ou est marquée « Néant » ; F1 saisie, sans brouillon ni rejet ;
- **SAISIE → REVUE** (au moins une) : date du jour ≥ fin de la saisie ; ou toutes les rubriques sans brouillon ni rejet
  (et non vides) ou marquées « Néant » ;
- **REVUE → CLOTUREE** (toutes) : 0 contrôle bloquant (**impératif**) ; 0 ligne SOUMIS ; F2 et F18 non vides et
  entièrement validées — **à vérifier : validées par le directeur** (le validateur de chaque ligne doit être enregistré) ;
- **passage forcé** : super-administrateur seulement, `motif` obligatoire, refusé si une condition impérative n'est pas
  remplie (clôture avec contrôles bloquants) ; journalisé avec `force: true` ;
- **réouverture** CLOTUREE → REVUE : super-administrateur, motif obligatoire ; les lignes VERROUILLE redeviennent
  VALIDE ; la version finale déjà générée reste archivée (jamais supprimée) ;
- à la **clôture** : les lignes VALIDE passent VERROUILLE ; les autres ne figurent pas dans la version finale.

Cycle des lignes (`moveTo`), à contrôler côté serveur :
- BROUILLON / REJETE → SOUMIS : auteur de la ligne uniquement ; pendant la saisie (pendant la revue : lignes rejetées seulement) ;
- SOUMIS → VALIDE ou → REJETE (motif obligatoire) : droit de validation, pendant la saisie ou la revue ;
- aucune écriture manuelle vers VERROUILLE ; aucune écriture sur une campagne clôturée ou en préparation ;
- `records?mine=true` (et tout appel d'un chercheur) : seulement ses lignes, quel que soit le paramètre.

Points d'attention (`attentionPoints`, seuls les nombres non nuls sont renvoyés) : doctorants inscrits dans l'année sans
établissement ; publications de l'année sans aucun auteur membre du laboratoire ; CIN absents ou ne faisant pas 8 chiffres
(doctorants, mastériens, cadres actifs) ; rubriques sans responsable et non « Néant » ; lignes SOUMIS depuis plus de 7 jours.

Tâches (`campaignTasks`) : « Valider N … (Fx) » par rubrique ayant des lignes soumises (droit de validation) ;
« Soumettre N brouillons » et « Corriger N lignes rejetées » (lignes du compte) ; une tâche par rubrique dont le compte
est responsable (F2 : « Compléter le résumé F2 », F18 : « Saisir le budget F18 avant l'arrêté du … »), FAIT si complète.
Échéance : arrêté du budget pour F18, fin de la revue pendant la revue, sinon fin de la saisie. Aucune tâche en
préparation ni après la clôture.

Rôles : le front distingue **super-administrateur** (ROLE_ADMIN : étapes, passage forcé, réouverture, paramètres,
validation), **directeur** (étapes, paramètres, validation ; voir Y-6), **administrateur** (validation, rejet, relances ;
pas de changement d'étape) et **chercheur** (ses lignes et ses tâches, soumission de ses brouillons). Le rôle
« administrateur » sans droit de pilotage n'existe pas encore côté back : prévoir un rôle (ex. `ROLE_GESTIONNAIRE`)
renvoyé à la connexion. Tous ces droits sont à appliquer côté serveur (le front masque seulement les actions).

Relances : envoi automatique `joursAvant` jours avant la fin de la saisie, aux seuls responsables de rubriques
incomplètes ; `relancesDisponibles: false` tant que le serveur n'envoie pas d'e-mails (le front désactive l'option).
Reprise N-1 : copie uniquement les données permanentes (membres toujours actifs, identité F1), sans doublon ; jamais de
données annuelles. Journal (`entite: RAPPORT`) : passage d'étape (avec `motif` et `force`), réouverture, paramètres,
reprise, soumission, validation, validation en lot, rejet (avec motif).

### Y-19. Rapport d'activité : écrans « Formulaires » et « Validation » · P2
`/admin/rapport/:annee/formulaires/:code` (les 18 rubriques) et `/admin/rapport/:annee/validation` (file de
validation). Activés avec `reportApi: true`. **Source unique des rubriques** : `src/app/report/report-sections.config.ts`
(titre, groupe, colonnes du tableau du rapport, champs de saisie, source des données, règles de complétude) ; cellules
calculées à partir des fiches du site : `src/app/report/section-cells.ts` ; droits par ligne : `src/app/report/form-rules.ts`.
Données fictives : `src/app/mocks/report-forms.mock.ts`.

**Colonnes à confirmer** : le rapport 2025 n'est pas dans le dépôt. Seules les colonnes de F4 (Nom et prénom · CIN ·
Établissement · Université) viennent du rapport ; F8, F10, F11, F12 et F16 reprennent les champs du cahier des charges ;
les autres sont `origine: 'a-confirmer'`. Les ajuster dans la configuration (un seul fichier) dès réception du rapport 2025.

```json
// GET  /api/report/{year}/sections        même contenu que GET /progress (Y-17) : état, compteurs, responsable par rubrique
// GET  /api/report/{year}/sections/{code}/records?mine=
[ { "id": "2026-F4-d-12", "code": "F4", "intitule": "Doctorant : A. Belhaj",
    "cellules": { "nom": "Asma Belhaj", "cin": "04107919", "etablissement": "ISI", "universite": "Université de Tunis El Manar" },
    "valeurs": null,                     // rubriques propres au rapport : valeurs saisies, clés = colonnes
    "etat": "BROUILLON" | "SOUMIS" | "VALIDE" | "VERROUILLE" | "REJETE",
    "auteur": "Leïla Haddad", "creeLe": "…", "soumisLe": "…" | null, "validePar": "…" | null, "valideLe": "…" | null,
    "motif": "…" | null, "mienne": false,
    "origine": { "ecran": "Doctorants", "route": "/admin/doctorants", "id": 12 } | null,
    "pieceJointe": { "nom": "convention.pdf", "url": "…" } | null, "annee": 2026 } ]
// POST   /api/forms/{code}          { "annee": 2026, "valeurs": { "titre": "…", "isbn": "…" } }   → ligne (état BROUILLON)
// PUT    /api/forms/{code}/{id}     { "annee": 2026, "valeurs": { … } }   → ligne ; une ligne VALIDE repasse SOUMIS
// DELETE /api/forms/{code}/{id}?annee=2026      (BROUILLON ou REJETE seulement)
// POST   /api/forms/{code}/{id}/fichiers/{champ}  multipart « fichier » (PDF ≤ 10 Mo, F16)  → { "url": "…" }
// PATCH  /api/report/{year}/sections/{code}       { "neant": true, "motif": "…" | null }   (refusé si la rubrique a des lignes)
// PATCH  /api/report/{year}/records/{id}/status   { "etat": "BROUILLON" | "SOUMIS" | "VALIDE" | "REJETE", "motif": "…" | null }
// POST   /api/report/{year}/records/bulk-status   { "ids": ["…"], "etat": "VALIDE" | "REJETE", "motif": "…" | null }  → { "traites": 12 }
// GET    /api/report/{year}/validation-queue?onglet=a-valider|valides|rejetes|tous&rubrique=&auteur=&axe=&depuis=&q=&page=
//        (aujourd'hui le front filtre GET /records ; mêmes lignes que /records, avec « validePar » et « pieceJointe »)
// GET    /api/report/{year}/records/{id}          { "row": { …ligne… }, "historique": [ …voir /history… ], "doublon": "…" | null }
// GET    /api/report/{year}/records/{id}/history  [ { "etat": "CREE" | "MODIFIE" | "SOUMIS" | "BROUILLON" | "VALIDE" | "REJETE" | "VERROUILLE",
//                                                    "date": "…", "auteur": "…", "motif": "…" | null } ]
// GET/PUT /api/forms/F2?annee=   { "historique": "…", "thematiques": "…", "bilan": "…", "soumettre": false }
//         → { …textes…, "etat": "BROUILLON", "motif": null, "misAJourPar": "…", "misAJourLe": "…" }   (500 caractères au plus par texte, refusé au-delà)
// GET/PUT /api/forms/F18?annee=  { "lignes": [ { "rubrique": "Équipement", "alloue": 12500.25, "engage": 9800 } ], "soumettre": false }
//         → { "lignes": […], "arrete": "2026-10-31", "etat": "…", "motif": null, "misAJourPar": "…", "misAJourLe": "…" }   (montants en TND, 3 décimales)
```
Règles (à appliquer côté serveur ; le front masque seulement les actions) :
- **cycle** : BROUILLON (modifiable par son auteur) → SOUMIS ; l'auteur peut **retirer** une ligne soumise (→ BROUILLON)
  tant que la saisie est ouverte ; SOUMIS → VALIDE ou REJETE (**motif obligatoire**, notification à l'auteur) ; modifier une
  ligne VALIDE la repasse SOUMIS ; VERROUILLE à la clôture ; campagne en préparation ou clôturée : aucune écriture ; en revue :
  seules les lignes rejetées se corrigent ;
- **auto-validation interdite** : une ligne ne peut pas être validée ni rejetée par son auteur, sauf super-administrateur ;
- **rubriques liées** (F1, F3, F4, F5, F6, F7, F9, F13, F14, F15, F17) : les lignes sont les fiches du site filtrées sur l'année
  (`source.filtre` de la configuration), jamais une seconde saisie ; le cycle de validation porte sur la ligne du rapport ;
- **complétude** d'une ligne : colonnes `completude` renseignées (CIN : 8 chiffres) ; « doublon probable » : même intitulé
  dans la rubrique ;
- **F2** : rédigé par la direction (ou le responsable de F2) ; **F18** : saisi par la direction, date d'arrêté = celle de la campagne ;
- **pièce jointe** : PDF de la publication (F7, F9), convention signée (F16), attestation de soutenance (F13, à prévoir) ;
- journal (`entite: RAPPORT`) : création, modification, suppression, soumission, retrait, validation, rejet (avec motif),
  validation ou rejet en lot, « Néant » (avec motif).

**Champs à ajouter sur les entités existantes** (statut de validation et année de référence sur chaque enregistrement) :
- **Iheb (membres)** : `universite` sur doctorants, mastériens, cadres et chercheurs (aujourd'hui lue seulement si
  l'établissement la nomme : « ISI, Université de Tunis El Manar ») ; `cin` sur les chercheurs (absent du modèle) ;
  `validation` et `anneeReference` sur cadres et chercheurs ; attestation de soutenance (PDF) sur les doctorants soutenus ;
- **Ahmed (publications)** : `editeur` et titre de l'ouvrage pour les chapitres (F9) ; indexation explicite (Scopus, Web of
  Science…) en plus du classement SJR (F7) ; `validation` et `anneeReference` ;
- **Brahim (événements, projets)** : `organiseParLabo` obligatoire à la création d'un événement (F15) ; `financement` /
  programme renseigné sur les projets (F17) ; `validation` et `anneeReference` sur événements et projets ;
- **Yassine (paramètres)** : **code de la structure** (ex. « LR… ») dans l'identité du site (F1, absent aujourd'hui).

### Y-20. Rapport d'activité : « Contrôles », « Récapitulatif », « Aperçu » et « Rapports » · P2
`/admin/rapport/:annee/controles`, `/recapitulatif`, `/apercu` et `/rapports`. Activés avec `reportApi: true` (et
`reportPreviewPdf: true` pour l'aperçu PDF). **Sources uniques** côté front, à reproduire côté serveur :
- contrôles : `src/app/report/report-checks.config.ts` (code, niveau, rubriques, message, correction, règle) et
  `src/app/report/report-checks.ts` (évaluation de référence, fonction pure) ;
- récapitulatif : `SUMMARY_LINES` dans `src/app/report/report-sections.config.ts` (codes I-1 à III-3, intitulés, rubrique source)
  et `SUMMARY_RULES` dans `src/app/report/report-rules.ts` (règles de calcul en français) ;
- gabarit du document : `src/app/report/report-document.ts` (ordre des parties, numérotation, intitulés, « Néant », CIN masqués,
  filigrane) : **le Word et le PDF générés doivent suivre la même structure que l'aperçu**.
Données fictives : `src/app/mocks/report-checks.mock.ts` et `src/app/mocks/report-files.mock.ts`.

**Codes II-4 à III-3 à confirmer** sur le rapport 2025 (absent du dépôt) : `origine: 'a-confirmer'` dans `SUMMARY_LINES`.

```json
// ── Contrôles ──────────────────────────────────────────────────────────────────────────────
// GET   /api/report/{year}/checks            { "bloquants": 3, "avertissements": 7 }   (inchangé, Y-17 : compte les contrôles en échec)
// GET   /api/report/{year}/checks/details
// POST  /api/report/{year}/checks/run        (relance l'évaluation ; même réponse)
{ "annee": 2026, "executeLe": "2026-11-22T15:40:00Z",
  "resultats": [ { "id": "CIN:F4", "code": "CIN", "niveau": "BLOQUANT" | "AVERTISSEMENT", "section": "F4",
                   "etat": "ECHEC" | "REUSSI" | "IGNORE",
                   "message": "2 CIN sont invalides ou en double",          // vide si réussi
                   "elements": [ { "libelle": "Doctorant : A. Belhaj", "detail": "CIN invalide : 8 chiffres attendus", "ligne": "2026-F4-d-12" | null } ],
                   "ignore": { "motif": "…", "par": "Salma Riahi", "le": "…" } | null } ] }
// PATCH /api/report/{year}/checks/{id}/ignore   { "motif": "…" }  (≥ 10 caractères ; null = rétablir)  → même réponse que /details
//        403 si le contrôle est BLOQUANT ; contrôle sans objet (données absentes) : omis de la liste

// ── Récapitulatif ──────────────────────────────────────────────────────────────────────────
// GET   /api/report/{year}/summary?detail=true     (sans detail : format Y-17 inchangé)
{ "annee": 2026, "source": "serveur", "calculeLe": "…",
  "valeurs":   { "corpsA": 9, "corpsB": 6, "doctorants": 21, "masteriens": 8, "cadres": 3, "publications": 14, "ouvrages": 0,
                 "chapitres": 2, "brevets": 0, "obtentions": 0, "habilitations": 1, "theses": 3, "masteres": 4,
                 "seminaires": 5, "conventions": 2, "projets": 6 },
  "precedent": { …mêmes clés… } | null,                  // rapport N-1 importé ou clôturé
  "lignes": [ { "code": "I-1", "valeur": 9, "precedent": 8, "elements": [ { "ligne": "2026-F3-c-leila-haddad", "libelle": "Enseignant-chercheur : L. Haddad" } ] } ],
  "axes": [ { "axe": "Intelligence artificielle", "publications": 6 } ] | null }   // une publication compte pour chacun de ses axes
// GET   /api/report/{year}/summary/export?format=csv|xlsx    → fichier (mêmes colonnes que l'écran + règle de calcul)

// ── Aperçu ─────────────────────────────────────────────────────────────────────────────────
// GET   /api/report/{year}/preview?format=json    données validées du document (lignes VALIDE ou VERROUILLE seulement)
{ "annee": 2026, "miseAJour": "2026-11-22T16:42:00Z",
  "identite": { "denomination": "…", "acronyme": "LIMTIC", "code": "LR…" | null, "etablissement": "…", "universite": "…",
                "chef": "…", "fonction": "Directeur du laboratoire", "telephone": "…", "email": "…", "adresse": "…", "logo": "…" | null },
  "resume": { "historique": "…", "thematiques": "…", "bilan": "…" } | null,
  "sections": [ { "code": "F4", "neant": false, "lignes": [ …lignes au format Y-19… ] } ],
  "budget": [ { "rubrique": "Équipement", "alloue": 12500.25, "engage": 9800 } ],
  "recapitulatif": [ …"lignes" du récapitulatif… ] }
// GET   /api/report/{year}/preview.pdf?cin=false  → application/pdf (même gabarit que la génération, filigrane si provisoire)
//        cin=true refusé (403) hors directeur et super-administrateur

// ── Génération et fichiers ─────────────────────────────────────────────────────────────────
// POST  /api/report/{year}/generate   { "formats": ["DOCX", "PDF", "XLSX", "ZIP"], "final": false, "withCin": false }  → { "tacheId": "t1a2b3" }
//        final=true refusé (409) s'il reste un contrôle bloquant ou si la campagne n'est ni en revue ni clôturée ;
//        withCin=true refusé (403) hors directeur et super-administrateur
// GET   /api/report/tasks/{id}
{ "id": "t1a2b3", "annee": 2026, "etat": "EN_COURS" | "TERMINEE" | "ANNULEE", "versionId": 6 | null,
  "fichiers": [ { "format": "DOCX", "nom": "LIMTIC_Rapport_activite_2026_v3_provisoire.docx", "progression": 64,
                  "etat": "EN_ATTENTE" | "EN_COURS" | "PRET" | "ECHEC" | "ANNULE", "taille": 412800 | null,
                  "erreur": "…" | null, "fichierId": 17 | null } ] }
// DELETE /api/report/tasks/{id}                          annule (fichiers non conservés)
// POST   /api/report/tasks/{id}/files/{format}/retry     relance un fichier en échec
// GET    /api/report/{year}/versions?detail=true         (sans detail : format Y-17 inchangé)
[ { "id": 6, "numero": 3, "annee": 2026, "nature": "PROVISOIRE" | "FINALE", "avecCin": false, "date": "…", "auteur": "…", "archivee": false,
    "fichiers": [ { "id": 17, "versionId": 6, "format": "DOCX", "nom": "…docx", "taille": 412800, "sha256": "…64 hex…",
                    "telechargements": 2, "telechargeParMoi": true } ],
    "signe": { …fichier… } | null } ]
//        les versions avecCin=true ne sont renvoyées qu'au directeur et au super-administrateur
// GET    /api/report/files/{id}/download     → { "url": "https://…signé…", "expireLe": "…" }  (lien valable 10 minutes ; 403 sans accès)
//        « {versionId} » du cahier des charges = identifiant d'un fichier généré (une version × un format)
// GET    /api/report/files/{id}/downloads    → [ { "par": "Karim Mansouri", "le": "…" } ]   (directeur et administrateurs)
// POST   /api/report/versions/{id}/signed    multipart « fichier » (PDF ≤ 20 Mo, version finale seulement) → version
// DELETE /api/report/versions/{id}/signed
// PATCH  /api/report/versions/{id}/archive   (refusé pour la version finale, qui ne se supprime jamais)
```
Règles :
- **fichiers produits par le serveur** : Word conforme au modèle 2025 (Apache POI ou docx4j), PDF, Excel (un onglet par tableau
  + le récapitulatif), ZIP de tous les fichiers ; nom `LIMTIC_Rapport_activite_{année}_v{n}_{provisoire|finale}[_avec_CIN].{ext}` ;
  filigrane « PROVISOIRE – NON VALIDÉ » sur chaque page d'une version provisoire ; CIN masqués (•••• 1234) sauf `withCin` ;
- **empreinte SHA-256** calculée à la génération et conservée ; un fichier généré n'est jamais modifié ;
- **journal** (`entite: RAPPORT`) : relance des contrôles, avertissement ignoré ou rétabli (avec motif), génération
  (version, formats, avec ou sans CIN, utilisateur), annulation, chaque téléchargement (version, format, CIN, utilisateur),
  dépôt ou retrait de la version signée, archivage ;
- **commentaires internes** par page de l'aperçu : onglet masqué tant que le serveur ne les gère pas (proposition :
  `GET/POST /api/report/{year}/comments { page, section, texte }`, visibles du back-office seulement).

### Y-21. Authentification : connexion Google, mot de passe oublié, messages d'erreur · P1 (sécurité)
Page `/auth` (`src/app/auth/`). Le front n'affiche jamais le texte brut du serveur pour une connexion refusée et
ne crée aucune session sans réponse du back. Notice de configuration Google : `docs/google-login.md`.

**1. Connexion avec Google** : `POST /api/auth/google` (activé côté front dès que `environment.googleClientId` est renseigné).
```json
// POST /api/auth/google   { "credential": "<jeton d'identité Google (JWT)>" }
// → 200 : même réponse que POST /api/auth/connexion, plus « nouveauCompte »
{ "accessToken": "…", "refreshToken": "…", "tokenType": "Bearer", "expiresIn": 900,
  "email": "…", "nom": "…", "prenom": "…", "role": "ROLE_UTILISATEUR", "nouveauCompte": true }
// → 401 : jeton invalide ou expiré · 403 { "code": "COMPTE_DESACTIVE" } ou { "code": "GOOGLE_REFUSE" } · 429 : trop de tentatives
```
- **vérifier le jeton côté serveur** avec la bibliothèque officielle `com.google.api-client:google-api-client`
  (`GoogleIdTokenVerifier`) : signature Google, `aud` = notre identifiant client (configuration, pas dans le code),
  `iss` ∈ { `accounts.google.com`, `https://accounts.google.com` }, expiration, `email_verified = true` ;
- retrouver le compte par `sub` Google, sinon par e-mail ; à défaut, le **créer avec `ROLE_UTILISATEUR`** (jamais
  administrateur, modérateur ou chercheur automatiquement ; l'administrateur change le rôle ensuite), nom et prénom
  repris de `family_name` / `given_name`, sans mot de passe utilisable ;
- **lier `sub`** au compte (nouvelle colonne `google_sub`, unique) ; un compte existant lié à un autre `sub` est refusé ;
- refuser les comptes désactivés (403 `COMPTE_DESACTIVE`) ; renvoyer les JWT habituels et `nouveauCompte` ;
- journal (`entite: COMPTE`) : « Connexion Google », « Création de compte via Google » ;
- le premier passage enchaîne sur `PUT /api/compte/domaines { domaineIds }` (existant) pour les centres d'intérêt.

**2. Contrat d'erreur de `POST /api/auth/connexion`** — **Fait** pour `/connexion` (401 message unique, 403
`COMPTE_DESACTIVE` seulement si le mot de passe est correct, 429 + `Retry-After` après 5 échecs en 15 min par e-mail ou
par IP). Reste la même limitation sur `/inscription`, `/google`, `/mot-de-passe-oublie` (phase 9). (aujourd'hui `DisabledException` / `LockedException` ne sont
pas traitées par `GlobalExceptionHandler`) :
- identifiants invalides ou e-mail inconnu : **401** avec un message unique, sans dire si l'e-mail existe ;
- compte désactivé (`actif = false`) : **403** `{ "code": "COMPTE_DESACTIVE", "message": "…" }` ;
- **limitation des tentatives** (par adresse IP et par e-mail, ex. 5 échecs en 15 minutes) : **429** avec l'en-tête
  `Retry-After` ; même limitation sur `/inscription`, `/google`, `/mot-de-passe-oublie`.

**3. Mot de passe oublié** : aucun endpoint aujourd'hui, le lien « Mot de passe oublié ? » est donc **masqué**.
```json
// POST /api/auth/mot-de-passe-oublie   { "email": "…" }
// → 202 toujours (même si l'e-mail est inconnu) : le front affiche « Si un compte existe pour cet e-mail, vous recevrez un lien »
// POST /api/auth/reinitialiser          { "token": "…", "nouveauMotDePasse": "…" }
// → 204 · 400 { "code": "JETON_INVALIDE" } (inconnu, expiré ou déjà utilisé) · 400 { "code": "MOT_DE_PASSE_FAIBLE" }
```
- jeton aléatoire (≥ 32 octets), stocké **haché**, valable 30 minutes, à usage unique ; lien envoyé par e-mail :
  `https://<site>/auth/reinitialisation?token=…` ;
- après réinitialisation : invalider tous les refresh tokens du compte ; journaliser la demande et la réinitialisation ;
- dès que ces endpoints existent, le front ajoute le lien, la fenêtre de demande et la page `/auth/reinitialisation`.
