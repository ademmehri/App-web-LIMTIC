# Rapport des tests de bout en bout : LIMTIC

Branche `fix/e2e` (rien n'a été poussé). Date : 4 décembre 2026.

**Résultat : 61 tests sur 61 réussis**, après remise à zéro de la base et redémarrage du back, avec le jeu de
démonstration chargé. Aucun test n'est désactivé, aucun contrôle de sécurité n'est contourné. Les constats
autrefois écrits en `expect.soft` sont devenus des vérifications strictes, et le contournement du compte
directeur dans `global-setup.ts` a disparu.

Autres vérifications :

- back : `mvn test`, 427 tests, 0 échec (1 ignoré) ;
- front : `ng test`, 13 fichiers et 20 tests réussis ;
- build : `ng build` sans erreur (avertissements de budget restants : section 5).

## 1. Environnement

| Élément | Valeur |
|---|---|
| Base | PostgreSQL 18 + pgvector 0.8.2, base dédiée `limtic_e2e`. La base de travail `research_db` n'a pas été touchée. |
| IA | Ollama local uniquement (`llama3.2`, `nomic-embed-text`). Aucun autre service d'IA. |
| Back | Spring Boot 3.3, lancé avec `backendweb-limtic/.env.e2e` (non commité) et `APP_DEMO_CHARGER_DONNEES=true`. |
| Front | `ng serve --configuration e2e` (`useMocks: false`, API réelles). |
| Captcha | ALTCHA, défi signé par le back (`/api/captcha/challenge`). Aucun service externe. |
| Données | Fictives uniquement : CIN `090xxxxx` à `099xxxxx`, e-mails `@limtic.test` et `@demo.limtic.tn`, DOI au préfixe d'exemple `10.5555`, PDF et images générés. |
| Outils | Playwright 1.65 (Chromium, 1 worker), axe-core, mammoth (lecture du Word). |

## 2. Résultat par parcours

| Parcours | Tests | Réussis |
|---|---|---|
| A : l'administrateur remplit le site | 12 | 12 |
| B : chercheur | 5 | 5 |
| C : validation | 2 | 2 |
| D : visiteur | 9 | 9 |
| E : utilisateur et recommandations | 3 | 3 |
| F : moteur de recherche documentaire | 8 | 8 |
| G : rapport d'activité | 7 | 7 |
| H : sécurité (dont H7 dans `z-limite-connexion.spec.ts`, joué en dernier) | 8 | 8 |
| I : responsive et accessibilité (I1 joué à 4 largeurs) | 7 | 7 |
| **Total** | **61** | **61** |

Évolution : 44/58 au premier passage, 61/61 aujourd'hui. Trois tests ont été ajoutés pour les nouvelles
fonctionnalités :

- H8 : mot de passe provisoire ;
- F8 : gestion des documents ;
- A5b : seules les fiches validées sont publiques.

## 3. Couverture des exigences

### Partie 1 : site public et administration

| Exigence | État | Test |
|---|---|---|
| Axes, chercheurs, doctorants, mastériens, cadres (CRUD admin) | OK | A2 à A5 |
| CIN chiffré et masqué partout, consultation journalisée (tous les membres) | OK | A3, A4, H4 |
| Photo des membres téléversée (type reconnu au contenu, journalisée) | OK | A3 |
| Import CSV : vérification, lignes écartées et leur motif dans le compte rendu | OK | A6 |
| Projets complets (financeur, programme, budget, coordinateur, partenaires, équipe) | OK | A7, D5 |
| Événements : programme, galerie rattachée à l'événement | OK | A8, D5 |
| Actualités avec circuit de validation (chercheur → en attente → validée ou rejetée) | OK | A9, B5, C2 |
| Paramètres et présentation du laboratoire ; journal d'audit de chaque action | OK | A10, A11 |
| Assistant de publication : type, revue, quartile, auteurs ordonnés, axe, résumé par Ollama | OK | B2 |
| Droits du chercheur (sa fiche, ses publications, 403 sur celles des autres) | OK | B1, B3, B4 |
| Validation des publications, motif de rejet obligatoire et visible par l'auteur | OK | C1 |
| Accueil : compteurs réels (`/api/public/stats`), sections, aucun débordement | OK | D1, I1 |
| Pages chercheur (onglet Publications), directeur, doctorants, axe ; fiches validées seulement | OK | D2, D3 |
| Publications : recherche, filtres, export BibTeX et CSV, citation | OK | D4 |
| Contact avec captcha ALTCHA, message reçu dans l'administration | OK | D6 |
| 404 HTTP en rendu serveur ; chatbot en streaming (Ollama) | OK | D7, D8 |
| Inscription avec captcha et domaines d'intérêt, recommandations (pgvector) | OK | E1, E2 |

### Partie 2 : rapport d'activité

| Exigence | État | Test |
|---|---|---|
| Campagne ouverte par le directeur sans passage forcé (F1 validée en préparation) | OK | G1 |
| F3 à F7, F13, F15 et F17 préremplis depuis le site (F7 : revue et indexation) | OK | G2 |
| F2 limité à 500 caractères ; F18 budget avec reliquat | OK | G3 |
| Activité récente de la campagne (`/events`) | OK | G4 |
| F10 et F11 « Néant » ; rubriques vides signalées ; validation en lot ; contrôles | OK | G1, G5 |
| Aperçu et Word (CIN masqués), liens signés, version avec CIN réservée au directeur | OK | G6 |
| Clôture et verrouillage, **sans contournement** | OK | G7 |

### Partie 3 : moteur de recherche documentaire

| Exigence | État | Test |
|---|---|---|
| Téléversement, extraction (titre, auteurs, année, langue, mots-clés) | OK | F1 |
| Écran de vérification (texte par page), publication avec visibilité | OK | F2 |
| Plein texte : « zygomorphique » trouvé page 5, surligné | OK | F3 |
| Recherche par le sens (question en français, article anglais trouvé) | OK | F4 |
| Thèmes, autocomplétion, documents similaires | OK | F5 |
| **Zéro fuite** (« public, résumé seul » et privé), y compris sur les pages publiques | **OK** | F6 |
| Pages publiques `/documents`, `/documents/{id}` et `/thematiques` | OK | F6 |
| Évaluation (30 requêtes jugées, nDCG@10, détection de fuite) | OK | F7 |
| Correction des métadonnées (contrôles), nouveau traitement, historique, pagination, suppression complète | OK | F8 |

### Sécurité

| Exigence | État | Test |
|---|---|---|
| 401 sans session ; jeton altéré ou forgé refusé ; 403 selon le rôle | OK | H1, H2 |
| `inscriptionAdmin` réservée au directeur ; rôle non choisi à l'inscription | OK | H3 |
| Aucune empreinte de mot de passe ni CIN en clair dans les réponses | OK | H4, G2 |
| CORS limité à l'origine du front ; aucun secret dans le dépôt | OK | H5, H6 |
| Limite des connexions par couple IP + e-mail (429, `Retry-After`) et limite large par IP | OK | H7 |
| Mot de passe provisoire à changer avant tout accès protégé | OK | Étape 0, H8 |
| Accessibilité : aucune violation axe grave ou critique (public et administration) ; menu mobile | OK | I2 à I4 |

## 4. Bugs et commits

Le détail est dans [`bugs-e2e.md`](bugs-e2e.md) : **39 bugs relevés, 39 corrigés**. Les BUG-37 à BUG-39
sont apparus avec le jeu de démonstration. La liste des modifications apportées au code d'Iheb, de Brahim et
d'Ahmed est dans [`../modifications-equipe.md`](../modifications-equipe.md).

Un commit par bug ou par fonctionnalité. Commits de la phase de correction, du plus récent au plus ancien :

| Commit | Objet |
|---|---|
| `1b6c74e` | Fil d'Ariane commun, carte « à la une » en composant (budgets CSS) |
| `0e0d237` | Specs de composants réparées |
| `bfa77f7` | Ordre de démarrage : premier administrateur avant la démonstration (BUG-39) |
| `df510a7` | Chercheurs actifs du tableau de bord (BUG-38) |
| `c9ebd0f` | Chiffres clés de l'accueil depuis `/api/public/stats` (BUG-37) |
| `1371b79` | Jeu de démonstration complet ; directeur sans contournement (BUG-16) |
| `f08550e` | Documents : métadonnées, nouveau traitement, suppression, pages publiques |
| `acc1e6a` | Compte rendu d'import (BUG-09) |
| `9cf5f96` | Photo des membres (BUG-15) |
| `019f346` | Galerie rattachée à l'événement (BUG-22) |
| `2e67c83` | Modèle complet du projet (BUG-21) |
| `8b0adcd` | Activité récente de la campagne (BUG-31) |
| `ec7d8dd` | Mot de passe provisoire (BUG-13) |
| `b3e59bc` | F7 à F9 et clôture du rapport (BUG-29) |
| `7dc5e90` | Onglet Publications des pages chercheur, doctorant et axe (BUG-17) |
| `10caae3` | Modèle bibliographique complet, motif du rejet visible (BUG-10, BUG-12) |
| `c57e6bc`, `8e86c02` | Captcha ALTCHA (BUG-14) |
| `4deb9d9` | Limite des connexions (BUG-35) |
| `d6cea89` | Ouverture de campagne sans forçage (BUG-28) |
| `da13d42` | Fiches publiques validées seulement (BUG-18) |
| `b29b4c4` | Circuit de validation des actualités (BUG-11) |
| `cd1f788` | CIN des doctorants, mastériens et cadres (BUG-08) |
| `285213b` | CIN masqué dans les lignes du rapport (BUG-36) |
| `5f09308` | Motif de rejet obligatoire (BUG-07) |
| `b327c2b`, `251914f`, `dafe904`, `561e34b`, `77d4f0f`, `c998485` et antérieurs | BUG-01 à 06, 19, 20, 23 à 27, 32 à 34 |

Les commits `fix(tests)` (`1bbc3cd`, `dac027c`, `57eb673`, `7d1abae`) ne touchent que l'outillage de test.
Ils n'affaiblissent aucune vérification.

## 5. Ce qui reste

- **Budgets du build** (avertissements, aucune erreur) :
  - bundle initial : 809 kB pour un budget de 500 kB. Il faudrait charger à la demande les écrans
    d'administration et les bibliothèques lourdes ;
  - sept feuilles de style dépassent 4 kB : `navbar.css` (7,2 kB), `researcher-filters.css`,
    `students-page.css`, `chatbot.css`, `profil-modal.css`, `researcher-card.css` et `director-admin.css`
    (4,1 à 5,6 kB). `home-hero.css` et `researcher-profile.css`, signalés au départ, sont corrigés ;
  - Leaflet n'est pas un module ESM.
- Effet « texte révélé au défilement » de l'accueil : les mots non encore atteints sont gris clair (contraste
  1,7:1). L'effet est voulu et désactivé par `prefers-reduced-motion`, donc il n'est pas compté comme bug.
  L'analyse axe est faite après défilement.
- Les PDF de démonstration sont publiés quelques secondes après le démarrage, une fois l'extraction par
  Ollama terminée. Si Ollama est arrêté, ils restent « à vérifier » : le journal du back le signale.

## 6. Démonstration

### Mise en route

```bash
# Base neuve, back recompilé et démarré avec les données de démonstration (APP_DEMO_CHARGER_DONNEES=true)
PSQL="/d/Program Files/PostgreSQL18/bin/psql" webfront-limtic/e2e/scripts/reset-e2e.sh build
# Front (dans webfront-limtic/) ; Ollama doit tourner
npx ng serve --configuration e2e --port 4200
```

Pour une base de démonstration hors tests, mettre `app.demo.charger-donnees=true` (ou
`APP_DEMO_CHARGER_DONNEES=true`) au premier lancement, puis remettre `false`. Le chargement est idempotent :
il ne fait rien si le compte témoin existe déjà.

### Contenu chargé (entièrement fictif)

| Élément | Contenu |
|---|---|
| Axes | 3 : modélisation et optimisation ; imagerie et extraction des connaissances ; intelligence artificielle |
| Membres | 8 chercheurs (dont le directeur), 6 doctorants (1 thèse soutenue), 4 mastériens, 2 cadres, fiches validées |
| Publications | 15 validées (2023 à 2026) : revues avec quartile, conférences avec rang CORE, chapitre, ouvrage, rapport technique ; auteurs reliés aux fiches |
| Projets | 3 (national, bilatéral, industriel), avec financeur, budget, partenaires et équipe ; 2 mis en avant |
| Événements | 4 : 2 passés avec galerie de photos (illustrations générées), 2 à venir |
| Actualités | 6 publiées, avec sommaire |
| Documents | 3 PDF publiés : 2 publics, 1 « public, résumé seul » |
| Rapport | Campagne de l'année écoulée en saisie (dates fixées, le directeur responsable de chaque rubrique, ouverture forcée avec motif) |

### Comptes

| Rôle | E-mail | Mot de passe |
|---|---|---|
| Administrateur | `admin.e2e@limtic.test` | Provisoire (`ADMIN_PASSWORD` de `.env.e2e`), à changer à la première connexion. Après les tests : `AdminE2e-Test-2026!` |
| Directeur | `karim.bensalah@demo.limtic.tn` | `Demo12345!` |
| Autres chercheurs de démonstration | `*@demo.limtic.tn` | `Demo12345!` |
| Chercheurs et utilisateur de test (créés par les parcours A et E) | `amel.testeur@limtic.test`, `bilel.essai@limtic.test`, `ulysse.visiteur@limtic.test` | voir `e2e/support/helpers.ts` |

### Déroulé conseillé

1. **Visiteur** :
   - l'accueil et ses compteurs ;
   - les chercheurs, puis la page de Leila Trabelsi (onglet Publications, badges Q1) ;
   - un axe ;
   - les publications (filtres, export BibTeX, Citer) ;
   - le projet DIAG-IA (partenaires, équipe) ;
   - la journée scientifique (galerie) ;
   - une actualité ;
   - `/documents` (chercher « ordonnancement »), une fiche « résumé seul » et `/thematiques` ;
   - le contact (ALTCHA) et le chatbot.
2. **Chercheur** : soumettre un article avec l'assistant (revue, Q1, coauteurs, axe, résumé par Ollama) et
   proposer une actualité, qui reste « en attente ».
3. **Administrateur** :
   - changer le mot de passe provisoire ;
   - valider la publication, rejeter l'actualité avec un motif ;
   - montrer le journal d'audit et la consultation journalisée d'un CIN ;
   - importer un CSV (compte rendu avec les lignes écartées) ;
   - téléverser la photo d'un membre.
4. **Utilisateur inscrit** : « Recommandé pour vous » sur `/publications`.
5. **Documents (administration)** :
   - téléverser un PDF, vérifier le texte extrait, corriger une métadonnée et publier ;
   - passer un article en « résumé seul » : le texte n'est plus trouvé et le PDF est refusé.
6. **Rapport** :
   - le directeur ouvre la campagne de l'année écoulée, déjà en saisie, avec ses rubriques préremplies (F7
     avec revue et indexation) ;
   - montrer le résumé F2, le budget F18, les contrôles, l'aperçu, le Word et le lien signé ;
   - passer en revue, puis clôturer.

## 7. Commandes

```bash
# 1. Base limtic_e2e à zéro, back recompilé et démarré (redémarrer le back vide aussi le blocage anti-force brute)
PSQL="/d/Program Files/PostgreSQL18/bin/psql" webfront-limtic/e2e/scripts/reset-e2e.sh build

# 2. Front (dans webfront-limtic/)
npx ng serve --configuration e2e --port 4200

# 3. Tests (Ollama doit tourner)
cd webfront-limtic
npx playwright test                       # suite complète, ~7 min
npx playwright test f-documents           # un parcours
npx playwright show-report                # rapport HTML (playwright-report/)
npx ng test --watch=false                 # specs du front
cd ../backendweb-limtic && ./mvnw test    # tests du back
```

Notes d'exécution :

- La suite suppose une base neuve : relancer `reset-e2e.sh` avant chaque exécution complète.
- `z-limite-connexion.spec.ts` est joué en dernier, car il bloque les connexions depuis 127.0.0.1. Le
  redémarrage du back les débloque.
- Les captures et traces des échecs sont dans `webfront-limtic/test-results/`.
