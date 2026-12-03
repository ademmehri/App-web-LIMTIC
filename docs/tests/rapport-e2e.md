# Rapport des tests de bout en bout : LIMTIC

Branche `fix/e2e`, créée depuis l'état de travail courant. Le travail non commité des phases 2 à 5 reste non
commité ; seules les corrections de bugs et l'outillage de test ont été commités. Rien n'a été poussé.
Date : 4 décembre 2026.

## 1. Environnement

| Élément | Valeur |
|---|---|
| Base | PostgreSQL 18 + pgvector 0.8.2, base dédiée `limtic_e2e`. La base de travail `research_db` n'a pas été touchée. |
| IA | Ollama local uniquement (`llama3.2`, `nomic-embed-text`). Aucun autre service d'IA. |
| Back | Spring Boot 3.3 lancé avec `backendweb-limtic/.env.e2e` (non commité) et les données de démonstration. |
| Front | `ng serve --configuration e2e` (`useMocks: false`, API réelles). |
| Captcha | Bouchon local Turnstile (`e2e/stubs/turnstile-stub.mjs`, port 8099). Aucun appel à Cloudflare. |
| Données | Fictives uniquement : CIN `099xxxxx`, e-mails `@limtic.test`, PDF générés par `e2e/fixtures/generate.mjs`. |
| Outils | Playwright 1.65 (Chromium), axe-core, mammoth (lecture du Word). |

## 2. Résultat par parcours

Dernière exécution complète, après remise à zéro de la base : **58 tests, 44 réussis, 14 en échec**.

Les 14 échecs sont tous des bugs relevés et non corrigés : décision fonctionnelle, gros chantier ou endpoint
manquant (voir section 4). Ces constats sont écrits en `expect.soft`, donc le test va jusqu'au bout et liste
tous les constats. Deux échecs sont stricts :

- D2 : page chercheur sans publications (BUG-17) ;
- G2 : CIN en clair dans les lignes du rapport (BUG-36).

| Parcours | Tests | Réussis | Échecs : cause |
|---|---|---|---|
| A : administrateur remplit le site | 11 | 9 | A4 : CIN en clair (BUG-08) ; A6 : compte rendu d'import (BUG-09) |
| B : chercheur | 5 | 3 | B2 : revue, Q1, auteurs et axe perdus (BUG-10) ; B5 : actualité sans validation (BUG-11) |
| C : validation | 2 | 1 | C1 : motif du rejet invisible pour l'auteur (BUG-12) |
| D : visiteur | 9 | 6 | D2 : onglet Publications vide (BUG-17) ; D3 : publications de l'axe (BUG-10) ; D5 : projet incomplet, galerie (BUG-21, BUG-22) |
| E : utilisateur et recommandations | 3 | **3** | (aucun) |
| F : moteur de recherche documentaire | 7 | **7** | (aucun) ; **test « zéro fuite » réussi** |
| G : rapport d'activité | 7 | 2 | G1 : ouverture forcée (BUG-28) ; G2 : CIN F4 (BUG-36) et revue F7 (BUG-10) ; G4 : `/events` (BUG-31) ; G5 et G7 : clôture bloquée par F7 (BUG-29) |
| H : sécurité | 7 | 6 | H4 : CIN en clair pour doctorants, mastériens et cadres (BUG-08) |
| I : responsive et accessibilité | 7 | **7** | (aucun) |

À noter :

- Parcours E et F : le résultat vaut après correction (BUG-24 à BUG-27).
- Parcours G : la génération Word, les CIN et les liens signés (G6) sont conformes ; la clôture n'est possible qu'avec un contournement.
- Parcours I : le résultat vaut après correction (BUG-33, BUG-34).

## 3. Couverture des exigences

### Partie 1 : site public et administration

| Exigence | État | Test |
|---|---|---|
| Axes, chercheurs, doctorants, mastériens, cadres (CRUD admin) | OK | A2 à A5 |
| CIN chiffré et masqué, consultation journalisée (chercheurs) | OK | A3 |
| CIN masqué pour doctorants, mastériens et cadres | **KO** (BUG-08, BUG-36) | A4, H4, G2 |
| Import CSV avec vérification serveur et ligne erronée écartée | OK (compte rendu imprécis : BUG-09) | A6 |
| Projets, événements (programme, galerie), actualités, paramètres | OK, avec des manques de modèle (BUG-21, BUG-22) | A7 à A10, D5 |
| Journal d'audit de chaque action | OK | A11 |
| Assistant de publication et résumé par Ollama | OK, mais type, revue, Q1, auteurs et axe non enregistrés (BUG-10) | B2 |
| Droits du chercheur (sa fiche, ses publications, 403 sur celles des autres) | OK | B1, B3, B4 |
| Validation des publications, motif de rejet obligatoire | OK (motif obligatoire : correction dans le travail non commité, BUG-07) | C1 |
| Circuit de validation des actualités | **Absent** (BUG-11) | B5, C2 |
| Accueil : compteurs réels, sections, aucun débordement | OK | D1, I1 |
| Pages chercheur, directeur, doctorants, axe | OK, sauf l'onglet Publications (BUG-17) | D2, D3 |
| Publications : recherche, export BibTeX et CSV, citation | OK | D4 |
| Contact avec captcha, message reçu dans l'administration | OK avec le bouchon (captcha de production non décidé : BUG-14) | D6 |
| 404 HTTP en rendu serveur | OK | D7 |
| Chatbot en streaming (Ollama) | OK | D8 |
| Inscription avec domaines d'intérêt, recommandations | OK | E1, E2 |

### Partie 2 : rapport d'activité

| Exigence | État | Test |
|---|---|---|
| Campagne ouverte par le directeur (dates, responsables) | OK, mais ouverture seulement forcée (BUG-28) | G1 |
| F3, F4, F5, F6, F7, F13, F15 et F17 préremplis depuis le site | OK (F7 sans revue : BUG-10) | G2 |
| F2 limité à 500 caractères ; F18 budget avec reliquat | OK | G3 |
| F10 et F11 « Néant » ; rubriques vides signalées | OK | G1, G5 |
| Soumission, validation en lot, contrôles | OK ; un contrôle bloquant ne peut pas être ignoré (voulu) | G5 |
| Récapitulatif chiffré | OK | G5 |
| Aperçu (CIN masqués) et aperçu PDF | OK | G6 |
| Génération Word vérifiée par mammoth (contenu, CIN masqués) | OK | G6 |
| Liens signés : sans session OK, lien altéré ou expiré refusé | OK | G6 |
| Version avec CIN : directeur seulement (403 pour l'admin et le chercheur) | OK | G6 |
| Clôture et verrouillage | OK **après contournement** ; bloquée tant qu'une publication figure en F7 (BUG-29) | G7 |

### Partie 3 : moteur de recherche documentaire

| Exigence | État | Test |
|---|---|---|
| Téléversement, extraction (titre, auteurs, année, langue, mots-clés) | OK (corrigé : BUG-25, BUG-26) | F1 |
| Doublon refusé (409) | OK | constaté pendant les tests |
| Écran de vérification (texte par page), publication avec visibilité | OK (corrigé : BUG-27) | F2 |
| Plein texte : « zygomorphique » trouvé page 5, surligné | OK | F3 |
| Recherche par le sens, question en français et article anglais trouvé | OK | F4 |
| Thèmes, autocomplétion, documents similaires | OK | F5 |
| **Zéro fuite** : « public, résumé seul » et privé | **OK** | F6 |
| Évaluation (30 requêtes jugées, nDCG@10, détection de fuite) | OK | F7 |

Le test F6 vérifie six points :

- téléchargement refusé pour un visiteur et pour un utilisateur inscrit ;
- texte intégral absent de la recherche, de l'extrait, de la recherche hybride et des documents similaires ;
- document privé absent de la recherche, de l'autocomplétion, des thèmes et de la recherche hybride ;
- liste, fiche et pages refusées aux non-gestionnaires.

Le front public n'a pas d'écran de recherche documentaire : `searchApi` est coupé, car la forme de
`/api/search` diffère. La recherche est donc testée par l'API ; l'administration des documents est testée
par l'interface.

### Sécurité

| Exigence | État | Test |
|---|---|---|
| 401 sans session ; jeton altéré ou forgé refusé | OK (corrigé : BUG-32) | H1 |
| 403 selon le rôle | OK | H2 |
| `inscriptionAdmin` réservée au directeur ; rôle non choisi à l'inscription | OK | H3 |
| Aucune empreinte de mot de passe dans les réponses | OK | H4 |
| Aucun CIN en clair dans les réponses publiques et les listes de chercheurs et de comptes | OK | H4 |
| Aucun CIN en clair pour doctorants, mastériens et cadres | **KO** (BUG-08, BUG-36) | H4, G2 |
| CORS limité à l'origine du front | OK | H5 |
| Aucun secret dans le dépôt (`git grep`, aucun `.env` suivi) | OK | H6 |
| 6 échecs de connexion donnent 429 et `Retry-After` | OK (blocage par IP discutable : BUG-35) | H7 |
| Accessibilité : aucune violation axe grave ou critique (public et administration) | OK (corrigé : BUG-33, BUG-34) | I3, I4 |
| Aucun débordement horizontal à 1440, 1024, 768 et 390 px ; menu mobile | OK | I1, I2 |

## 4. Bugs

Le détail est dans [`bugs-e2e.md`](bugs-e2e.md) : 36 bugs relevés.

| Statut | Nombre | Bugs |
|---|---|---|
| Corrigés et commités (un commit par bug) | 16 | BUG-01 à 06, 19, 20, 23 à 27, 32 à 34 |
| Corrigés dans le travail non commité | 2 | BUG-07 (motif de rejet), BUG-30 (faux avertissement du bilan) |
| Non corrigés : décision, gros chantier ou endpoint manquant | 18 | BUG-08 à 18 (BUG-16 contourné dans les tests), 21, 22, 28, 29, 31, 35, 36 |

Commits de correction, du plus ancien au plus récent :

| Commit | Bug | Correction |
|---|---|---|
| `81be619` | BUG-01 | Démarrage du back |
| `69b84f5` | BUG-02 | Projets mis en avant |
| `211aa14` | BUG-03 | Brouillons d'actualités publics |
| `8f00e7c` | BUG-05 | Galerie |
| `de15218` | BUG-06 | Création d'actualité en 500 |
| `07140c9` | BUG-04 | Modification d'un axe |
| `f8e85ab` | BUG-19 | 404 en rendu serveur |
| `0dfcf87` | BUG-20 | Programme PDF |
| `cf31f4f` | BUG-23 | Domaine d'intérêt obligatoire |
| `82e5a9a` | BUG-24 | Recommandations vides |
| `c998485` | BUG-25 | Langue des documents |
| `77d4f0f` | BUG-26 | Fuite par les mots-clés |
| `561e34b` | BUG-27 | Écran de vérification |
| `b327c2b` | BUG-32 | 500 sur `mes-publications` |
| `251914f` | BUG-33 | Contraste du lien actif |
| `dafe904` | BUG-34 | Nom accessible « Suivez-nous » |

**Bloquants pour la démonstration, encore ouverts** :

| Bug | Problème | À faire |
|---|---|---|
| BUG-10 | Le modèle de publication ne garde ni le type, ni la revue, ni le quartile, ni les auteurs multiples, ni l'axe. | Compléter le modèle de publication. |
| BUG-17 | Page chercheur sans publications. | Créer l'endpoint ; dépend de BUG-10. |
| BUG-29 | La campagne ne peut pas être clôturée si F7 contient une publication. | Dépend de BUG-10. |

**Décisions à prendre** :

| Bug | Question |
|---|---|
| BUG-08 et BUG-36 | CIN des doctorants, mastériens et cadres : aligner sur le modèle des chercheurs (masquage et consultation journalisée) ? |
| BUG-11 | Circuit de validation des actualités ? |
| BUG-14 | Captcha de production : altcha ou Turnstile ? |
| BUG-18 | Les fiches non validées doivent-elles être publiques ? |
| BUG-28 | Ouverture de campagne : autoriser F1 en préparation, ou retirer la condition ? |
| BUG-35 | Limitation des connexions : quel seuil par IP ? |

**Autres manques** : BUG-09, 12, 13, 15, 16, 21, 22 et 31.

## 5. Ce qui manque

- Modèle de publication complet (BUG-10). C'est le principal manque : il touche la page chercheur, les
  filtres, les badges Q1, la rubrique F7 et la clôture du rapport.
- Endpoints absents côté back :
  - publications d'un chercheur ;
  - téléversement de photo d'un membre ;
  - activité récente du rapport (`/events`) ;
  - modification et retraitement des métadonnées d'un document (`documentsMetadataApi` et `documentsReprocessApi` coupés dans le front).
- Écran public de recherche documentaire branché sur `/api/search` (forme de réponse à aligner).
- Partenaires des projets ; galerie rattachée à un événement.
- Changement forcé du mot de passe provisoire de l'administrateur (BUG-13).
- Captcha de production (BUG-14).
- Effet « texte révélé au défilement » de l'accueil : les mots non encore atteints sont gris clair (contraste 1,7:1). L'effet est voulu et désactivé par `prefers-reduced-motion`, donc il n'est pas compté comme bug. L'analyse axe est faite après défilement.

## 6. Démonstration

Comptes de test (base `limtic_e2e` uniquement) :

| Rôle | E-mail | Mot de passe |
|---|---|---|
| Administrateur | `admin.e2e@limtic.test` | `AdminE2e-Test-2026!` (fixé dans `.env.e2e`) |
| Directeur | `karim.bensalah@demo.limtic.tn` | `Demo12345!` (promu directeur par `global-setup.ts`) |
| Chercheur 1 | `amel.testeur@limtic.test` | `Chercheur1-E2e!` |
| Chercheur 2 | `bilel.essai@limtic.test` | `Chercheur2-E2e!` |
| Utilisateur | `ulysse.visiteur@limtic.test` | `Utilisateur-E2e!` |

Les comptes chercheurs et utilisateur sont créés par les parcours A et E.

Déroulé conseillé, qui évite les bloquants ouverts :

1. Visiteur : accueil, chercheurs, page d'un doctorant, publications (recherche, export BibTeX, Citer),
   événement avec programme, actualité, contact, chatbot.
2. Chercheur : soumettre une publication avec l'assistant (résumé par Ollama). Ne pas insister sur la revue,
   le Q1 ou l'axe (BUG-10).
3. Administrateur : valider la publication, puis rejeter une autre publication avec un motif. Montrer le
   journal d'audit et la consultation journalisée d'un CIN de chercheur.
4. Utilisateur inscrit : « Recommandé pour vous » sur `/publications`.
5. Documents : téléverser les 3 PDF, vérifier le texte extrait, publier. Puis, par l'API ou un client HTTP,
   chercher « zygomorphique » (page 5), passer l'article en « résumé seul » et montrer que le mot n'est plus
   trouvé et que le PDF est refusé.
6. Rapport : le directeur ouvre la campagne (passage forcé avec motif, BUG-28), montre les rubriques
   préremplies, le résumé F2, le budget F18, les contrôles, l'aperçu, le Word et le lien signé. Pour clôturer,
   il faut retirer la publication de F7 et passer F7 en « Néant » (BUG-29).

## 7. Commandes

```bash
# 1. Remettre la base limtic_e2e à zéro (avec recompilation du back) et démarrer le back
PSQL="/d/Program Files/PostgreSQL18/bin/psql" webfront-limtic/e2e/scripts/reset-e2e.sh build

# 2. Bouchon captcha et front (deux terminaux, dans webfront-limtic/)
node e2e/stubs/turnstile-stub.mjs
npx ng serve --configuration e2e --port 4200

# 3. Tests (Ollama doit tourner)
cd webfront-limtic
npx playwright test                       # suite complète, ~5 min
npx playwright test f-documents           # un parcours
npx playwright show-report                # rapport HTML (playwright-report/)
npx playwright show-trace test-results/<test>/trace.zip
```

Notes d'exécution :

- La suite suppose une base neuve, donc relancer `reset-e2e.sh` avant chaque exécution complète.
- `z-limite-connexion.spec.ts` est joué en dernier. Il bloque les connexions depuis 127.0.0.1 pendant 15 minutes ; le redémarrage du back les débloque.
- Les captures et traces des échecs sont dans `webfront-limtic/test-results/`.
