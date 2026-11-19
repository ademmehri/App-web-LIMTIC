# Back-office : besoins côté back

Ce fichier liste ce que le front de l'espace d'administration (`/admin`) attend du back.
Le front ne modifie pas `backendweb-limtic/`.

En attendant ces endpoints, le front utilise des données fictives (`src/app/mocks/`). Elles ne
sont actives qu'en développement, avec `useMocks` dans `environment.development.ts`. En
production, un écran sans endpoint affiche un état « indisponible » et jamais de chiffre inventé.

Statut : **À faire** · **Partiel** (le front contourne) · **Fait**.

---

## Yassine — comptes, rôles, sécurité, statistiques, audit

### 1. `PUT /api/admin/comptes/{id}` manquant — À faire
Le front appelait cet endpoint, mais il n'existe pas : la modification d'un compte échouait toujours.
Côté front, le rôle et l'activation passent maintenant par les deux PATCH existants. Le nom, le
prénom et l'e-mail sont en lecture seule, avec la mention « Bientôt disponible ».
```json
// requête
{ "nom": "Haddad", "prenom": "Leïla", "email": "l.haddad@isi.utm.tn" }
// réponse 200 : le compte, sans mot de passe (voir 2)
```

### 2. `GET /api/admin/comptes` expose le hash du mot de passe — À faire (sécurité)
Le contrôleur renvoie l'entité `Compte` telle quelle. `motDePasse` n'a pas de `@JsonIgnore`,
donc les hashes partent dans la réponse. Il faut renvoyer un DTO :
```json
{ "id": 4, "nom": "Haddad", "prenom": "Leïla", "email": "l.haddad@isi.utm.tn",
  "role": "ROLE_MODERATEUR", "actif": true, "dateCreation": "2025-10-02T09:14:00" }
```
Le front lit `actif` (le champ `verified` qu'il lisait avant n'a jamais existé).

### 3. `POST/DELETE /api/moderateur/home/content` sans `@PreAuthorize` — À faire (sécurité)
N'importe quel compte connecté peut modifier ou supprimer les sections de la page d'accueil.
Il faut ajouter `@PreAuthorize("hasRole('ADMIN')")`. Côté front, l'écran « Page d'accueil »
est déjà réservé à l'administrateur.

### 4. Rôle administrateur refusé sur les endpoints modérateur — À faire
`/api/moderateur/news` et `/api/moderateur/projects` (POST, PUT, DELETE) exigent
`hasRole('MODERATEUR')` : l'administrateur reçoit un 403 sur les écrans Actualités et Projets.
Il faut passer à `hasAnyRole('ADMIN','MODERATEUR')`.

### 5. Contrôle de propriété des contenus — À faire
Un chercheur (`ROLE_MODERATEUR`) ne doit modifier ou supprimer que ses propres actualités,
projets et publications. Le front filtre déjà à l'affichage ; le back doit refuser le reste
(403 si l'auteur n'est pas le compte connecté, sauf pour l'administrateur).
- `Project` n'a pas d'auteur : il faut ajouter `auteurId` pour que « Mes projets » puisse filtrer.

### 6. `ROLE_DIRECTEUR` — À faire
Aujourd'hui, le directeur est reconnu en comparant l'e-mail de son compte à celui de sa fiche
(`AdminAccess.isDirector()` côté front, seul endroit à changer). Ce qu'il faut :
- ajouter `ROLE_DIRECTEUR` à l'enum `Role` ;
- autoriser ce rôle partout où `ADMIN` est autorisé, sauf sur la page d'accueil et la gestion des
  comptes administrateurs.

### 7. Journal d'audit — À faire
Le tableau de bord et la page « Journal d'audit » en dépendent. Sans lui, le tableau de bord
reconstitue l'activité à partir des dépôts réels et le signale.
```json
// GET /api/admin/audit/recent?limite=5  → AuditEntry[]
// GET /api/admin/audit?page=0&taille=20 → AuditPage
{ "items": [
    { "id": 12, "action": "VALIDATION", "entite": "PUBLICATION",
      "libelle": "Explainable graph neural networks for clinical triage",
      "auteur": "Administration", "date": "2026-11-19T10:12:00+01:00" } ],
  "total": 128, "page": 0, "taille": 20 }
```
- `action` : `CREATION | MODIFICATION | SUPPRESSION | VALIDATION | REJET | CONNEXION` ;
- `entite` : `PUBLICATION | CHERCHEUR | DOCTORANT | MASTERIEN | CADRE | COMPTE | EVENEMENT | ACTUALITE | AXE | PROJET | PARAMETRES`.

### 8. Recherche globale (Ctrl+K) — Partiel
Le front filtre aujourd'hui les listes déjà chargées. Pour passer à l'échelle :
```json
// GET /api/admin/recherche?q=haddad&limite=5
{ "membres": [ { "id": 4, "type": "CHERCHEUR", "libelle": "Leïla Haddad", "detail": "ISI" } ],
  "publications": [ { "id": 31, "libelle": "…", "detail": "2025 · Leïla Haddad" } ],
  "evenements": [ { "id": 7, "libelle": "…", "detail": "2026-12-03" } ] }
```

### 9. Notifications — Partiel
La cloche agrège aujourd'hui les publications en attente, les propositions d'événements et les
messages non lus. Un endpoint dédié éviterait trois appels :
```json
// GET /api/admin/notifications
{ "publicationsEnAttente": 3, "propositionsEvenements": 2, "messagesNonLus": 5 }
```

### 10. Pagination `?page=&size=` — À faire
Toutes les listes admin renvoient des tableaux complets. Le `data-table` gère les deux modes ;
dès que ce format existe, il pagine côté serveur sans changer les écrans :
```json
// GET /api/admin/chercheurs?page=0&size=25&sort=nom,asc&q=…
{ "content": [ … ], "totalElements": 132, "page": 0, "size": 25 }
```
C'est le format `Page` de Spring, aplati en `content`, `totalElements`, `page` et `size`.

### 11. Statistiques du tableau de bord — Partiel (facultatif)
Le front calcule les tuiles à partir des listes. Un endpoint éviterait de charger toutes les
publications :
```json
// GET /api/admin/statistiques
{ "publicationsValidees": 214, "publicationsEnAttente": 3, "chercheursActifs": 41, "doctorantsEnCours": 37,
  "parAnnee": [ { "annee": 2025, "REVUE": 22, "CONFERENCE": 31, "CHAPITRE": 4, "AUTRE": 2 } ],
  "parAxe":   [ { "axeId": 1, "nom": "Données et systèmes intelligents", "publications": 64 } ] }
```
Pour un chercheur, il faudrait le même format, limité à ses propres données, sur
`GET /api/compte/moi/statistiques`.

---

## Ahmed — publications

### 1. Motif de rejet — À faire
L'interface rend le motif obligatoire et envoie `{ "statut": "REJETEE", "motif": "…" }`. Le back
l'ignore tant que `ChangerStatutRequest` ne déclare pas ce champ. Il faut :
- ajouter le champ :
  ```java
  private String motif; // obligatoire si statut = REJETEE (10 caractères min.)
  ```
- l'exposer dans `PublicationResponse`, sous le nom `motifRejet`, pour que l'auteur le voie dans
  « Mes publications ».

### 2. Type et axes de la publication — À faire
Le graphique « Publications par année » empile par type, et l'anneau répartit par axe. Sans ces
champs, tout tombe dans « Autre ou non renseigné » et l'anneau affiche les chercheurs par axe.
Il faut ajouter à `PublicationResponse` :
```json
{ "type": "REVUE", "axes": [ { "id": 1, "nom": "Données et systèmes intelligents" } ] }
```
`type` prend les valeurs `REVUE | CONFERENCE_INTERNATIONALE | CONFERENCE_NATIONALE | CHAPITRE | RAPPORT_TECHNIQUE | THESE`.
Les champs détaillés par type (journal, volume, quartile, CORE, ISBN…) et les auteurs ordonnés
seront précisés avec l'assistant de saisie (partie 2).

---

## Iheb — membres

### 1. Cadres équivalents assistant — À faire
Le menu « Cadres » affiche « Écran en préparation » en attendant. Il faut un CRUD sur le modèle
des doctorants :
```json
// GET|POST /api/admin/cadres · GET|PUT|DELETE /api/admin/cadres/{id}
{ "id": 3, "nom": "Ben Salem", "prenom": "Amine", "cin": "01234567", "email": "…",
  "photoUrl": null, "grade": "Ingénieur principal", "etablissement": "ISI",
  "axeId": 2, "dateRecrutement": "2021-09-01", "statut": "ACTIF" }
```
`statut` vaut `ACTIF` ou `ARCHIVE`. Le CIN ne doit être renvoyé qu'à l'administrateur et au
directeur.

### 2. Axes de recherche enrichis — À faire
Un « domaine » côté back est un « axe de recherche » côté interface. L'écran utilise déjà le vrai
CRUD (`/domaines`, `/admin/domaines`) pour le nom et la description. Les champs suivants restent
fictifs jusqu'à l'enrichissement de l'entité `Domaine` :
```json
{ "id": 1, "nom": "…", "description": "…", "slug": "donnees-systemes-intelligents",
  "phraseForte": "…", "responsables": [ 4, 9 ], "sousThemes": [ "…" ],
  "imagePrincipale": "…", "imageSecondaire": "…", "galerie": [ { "url": "…", "legende": "…" } ] }
```
Le multipart passe par `PUT /api/admin/domaines/{id}` : partie `donnees` en JSON, plus
`imagePrincipale`, `imageSecondaire` et `galerie[]`.

### 3. Doctorants et mastériens (administration) — À faire
Ces endpoints sont déjà appelés par le front, avec les données fictives en développement :
- `GET|POST /api/admin/{doctorants|masteriens}`, `PUT|DELETE …/{id}` ;
- `PATCH …/{id}/soutenance` `{ "dateSoutenance": "2026-06-30", "mention": "Très honorable" }` ;
- `POST …/import` (CSV) → `{ "importes": 12, "erreurs": [ { "ligne": 4, "message": "…" } ] }` ;
- `GET …/export` (CSV).

Le format complet est dans `src/app/models/student.model.ts`.

---

## Brahim — événements

### 1. Propositions d'événements des chercheurs — À faire
Elles s'affichent dans « À valider » (tableau de bord) et dans la cloche.
```json
// GET /api/admin/evenements/propositions
[ { "id": 1, "titre": "…", "type": "ATELIER", "debut": "2026-12-01T09:30:00+01:00",
    "fin": "2026-12-01T12:30:00+01:00", "lieu": null, "proposePar": "Leïla Haddad",
    "soumisLe": "2026-11-18T16:02:00+01:00" } ]
// PATCH /api/admin/evenements/propositions/{id}   { "statut": "VALIDEE" | "REJETEE" | "EN_ATTENTE" }
```
`EN_ATTENTE` sert à annuler une décision (bouton « Annuler » du toast).

### 2. Administration des événements — À faire
Ces endpoints sont déjà appelés par le front, avec les données fictives en développement :
- `GET /api/admin/evenements` ;
- `POST` et `PUT /api/admin/evenements/{id}`, en multipart : partie `donnees` en JSON, plus
  `image`, `programmePdf` et `galerie[]`.

Le format est dans `src/app/models/event.model.ts`. Le programme, la galerie (légendes, ordre,
couverture) et les pièces jointes seront précisés avec la partie 3.
