# Modifications du code de l'équipe (branche `fix/e2e`)

Pendant la correction des bugs relevés par les tests de bout en bout, j'ai repris la responsabilité du back.
J'ai dû modifier du code écrit par Iheb, Brahim et Ahmed. La règle suivie : **garder leur logique quand elle
est correcte**, compléter ce qui manquait, et ajouter de nouvelles classes à côté plutôt que réécrire quand
c'était possible.

Chaque ligne indique le fichier touché, la raison et le commit. Le détail des bugs est dans
[`tests/bugs-e2e.md`](tests/bugs-e2e.md).

## Iheb : membres (chercheurs, doctorants, mastériens, cadres) et données de démonstration

| Fichiers | Modification | Raison | Commit |
|---|---|---|---|
| `DoctorantAdminDto`, `MasterienAdminDto`, `CadreAdminDto`, `MembreMapper` | Le champ `cin` devient `cinMasque` (masqué par le mapper). Nouveau `MembreCinAdminController` : `GET /{id}/cin`, consultation journalisée, comme pour les chercheurs. | BUG-08 : CIN en clair dans les réponses d'administration. | `cd1f788` |
| `MembrePublicService`, `StatistiquesPubliquesService`, test `ServicesSiteTest` | Listes publiques filtrées sur les fiches validées ou verrouillées ; fiche non validée → 404 ; même filtre pour le directeur, les encadrements, les membres d'axe et les compteurs. | BUG-18 : fiches en brouillon visibles du public. | `da13d42` |
| `runner/DonneesDemoLoader` | Logique conservée (référentiels, membres, validation des formulaires, idempotence par le compte témoin). Ajouts : 3 axes sans virgule dans le nom (le front découpe `researchAxis` sur la virgule) ; 2 chercheurs, 3 doctorants et 2 mastériens ; promotion du directeur par `CompteAdminService.changerRole` ; appel au nouveau `DonneesDemoContenu` (publications, projets, événements, actualités, PDF, campagne). | Phase 4 : jeu de démonstration complet, et suppression du contournement de `global-setup.ts` (BUG-16). | `1371b79` |
| `runner/DonneesDemoLoader` | `@Order(LOWEST_PRECEDENCE)` : le chargeur passe après la création du premier administrateur. | Sans ordre fixé, le chargeur pouvait passer en premier. Il crée alors un directeur, et le premier administrateur n'était plus créé (connexion admin en 401, échec intermittent). | `bfa77f7` |

## Brahim : contact, événements, galerie et documents

| Fichiers | Modification | Raison | Commit |
|---|---|---|---|
| `CaptchaService` | Réécrit pour ALTCHA (preuve de travail signée HMAC, hébergée par le back) au lieu de Cloudflare Turnstile. La méthode `verifierToken` garde la même signature. Nouveau `CaptchaController` (`/api/captcha/challenge`), `InscriptionRequest.captchaToken`, vérification dans `AuthController`. Configuration Turnstile supprimée. | BUG-14 : le front utilisait ALTCHA, le back vérifiait Turnstile, donc le formulaire de contact ne pouvait pas aboutir. | `8e86c02` |
| `CaptchaService` | `@Autowired` sur le constructeur injecté (la classe en a deux). | Le back ne démarrait plus après le commit précédent. | `c57e6bc` |
| `GalleryPhoto`, `GalleryRepository`, `GalleryService`, `ModeratorGalleryController`, `GalleryPhotoDto`, `EventService.delete` | Logique d'envoi des photos conservée. Ajouts : champ `eventId` ; photos d'un événement (`?evenement=`) ; `evenementId` vérifié à l'envoi. À la suppression d'un événement, ses photos sont détachées et restent dans la galerie générale. | BUG-22 : galerie sans lien avec les événements. | `019f346` |
| Documents : `DocumentController` et `DocumentService` **inchangés** | Nouvelles classes ajoutées à côté : `DocumentGestionService` et `DocumentGestionController` (`PUT /{id}`, `POST /{id}/retraiter`, `DELETE /{id}`, `GET ?page=`), `PublicDocumentController` (`GET /api/public/documents/{id}`). Le nouveau traitement réutilise `DocumentProcessingService.traiterAsync`. | Fonctionnalités manquantes de la partie 3 : correction des métadonnées, nouveau traitement, suppression, fiche publique. | `f08550e` |

## Ahmed : publications

| Fichiers | Modification | Raison | Commit |
|---|---|---|---|
| `Publication`, nouvelle entité `AuteurPublication`, `PublicationResponse`, `PublicationController`, `IaService.retirerPublication`, `ReindexationRunner` | Modèle bibliographique complet : type, revue, conférence, ouvrage, institution, éditeur, volume, numéro, pages, ISSN, ISBN, lieu, pays, dates, indexations, quartile, rang CORE, facteur d'impact, axes, auteurs ordonnés, visibilité, motif du rejet. `PublicationRequest` est inchangé ; la partie JSON `details` est lue par le contrôleur. | BUG-10 : type, revue, Q1, auteurs et axe perdus. BUG-12 : motif du rejet invisible pour l'auteur. | `10caae3` |
| `PublicationService` | Logique conservée : DOI unique, PDF, audit, propriété. Ajouts : validation par type (`PublicationDetailsService`), visibilité de la fiche et du PDF, motif du rejet stocké puis effacé à la nouvelle soumission, filtres, consultation d'une fiche non validée → 404, indexation déplacée dans le service. | BUG-10, BUG-12. | `10caae3` |
| `PublicationService` | `publiquesDuChercheur`, `publiquesDuDoctorant` et `publiquesDeLAxe`, utilisés par le nouveau `PublicPublicationsController`. | BUG-17 : onglet « Publications » vide sur la page d'un chercheur. | `7dc5e90` |

## Code commun : authentification et module modérateur

| Fichiers | Modification | Raison | Commit |
|---|---|---|---|
| `News`, `NewsService`, `ModeratorNewsController`, test `DroitsMockMvcTest` | Statut (brouillon, en attente, publiée, rejetée), motif du rejet, validateur et date. Le statut à la création dépend du rôle. Ajout de `valider` et `rejeter` ; la liste dépend du lecteur. | BUG-11 : une actualité proposée par un chercheur était publiée sans validation. | `b29b4c4` |
| `Project`, `ProjectDto`, `ProjectService`, `ModeratorProjectController`, `ProprieteContenuService` | Logique conservée (audit, mise en avant). Ajouts : acronyme, programme, convention, budget, coordinateur, partenaires et équipe ; contrôle du titre, des dates, du budget et des partenaires ; noms repris des fiches. Le projet est modifiable par l'auteur, le coordinateur ou un membre, mais supprimable seulement par l'auteur ou le coordinateur. | BUG-21 : partenaires, coordinateur, financeur et type perdus. | `2e67c83` |
| `AuthService.changerMotDePasse`, `CreationCompteAdminRequest`, `CompteAdminService.creer`, `SecurityConfig`, `JwtAuthEntryPoint` | Le nouveau mot de passe doit différer de l'ancien. Les comptes créés par l'administration reçoivent un mot de passe provisoire. Le nouveau filtre `MotDePasseProvisoireFilter` répond 403 `MOT_DE_PASSE_PROVISOIRE` tant que le mot de passe n'a pas été changé. | BUG-13 : changement du mot de passe provisoire non imposé. | `ec7d8dd` |
