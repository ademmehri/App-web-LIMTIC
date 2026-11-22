# Connexion avec Google

La page `/auth` propose « Continuer avec Google » grâce à **Google Identity Services** (bouton officiel rendu
par Google). Le bouton n'apparaît que si un identifiant client OAuth est configuré dans le front **et** que le
back expose `POST /api/auth/google` (voir `docs/backend-todo.md`, Y-21).

## 1. Créer l'identifiant client OAuth

1. Ouvrir la [Google Cloud Console](https://console.cloud.google.com/) avec le compte Google du laboratoire et
   créer (ou choisir) un projet, par exemple « LIMTIC site ».
2. **API et services → Écran de consentement OAuth** :
   - type d'utilisateur **Externe** ;
   - nom de l'application (« LIMTIC »), e-mail d'assistance, logo facultatif ;
   - domaines autorisés : le domaine de production du site ;
   - liens vers la politique de confidentialité (`https://<domaine>/confidentialite`) et les mentions légales ;
   - champs d'application : seulement `openid`, `email` et `profile` (aucun champ sensible) ;
   - publier l'application (statut « En production ») une fois les tests terminés.
3. **API et services → Identifiants → Créer des identifiants → ID client OAuth** :
   - type d'application : **Application Web** ;
   - nom : « LIMTIC – site web » ;
   - **Origines JavaScript autorisées** :
     - développement : `http://localhost:4200` (et `http://localhost:4000` pour tester le rendu serveur) ;
     - production : l'URL publique du site, par exemple `https://limtic.example.tn` (sans chemin ni barre finale) ;
   - **URI de redirection autorisés** : aucun (le bouton fonctionne en fenêtre surgissante).
4. Copier l'**ID client** (forme `1234567890-abc….apps.googleusercontent.com`). Il n'est pas secret ; le
   **code secret client** n'est pas utilisé par le front et ne doit jamais y figurer.

## 2. Configurer le front

Dans `src/environments/environment.development.ts` (et `environment.ts` pour la production) :

```ts
googleClientId: '1234567890-abc….apps.googleusercontent.com',
```

Laisser la valeur vide masque le bouton et le séparateur « ou ».

## 3. Configurer le back (Yassine)

Le même ID client sert d'**audience** attendue lors de la vérification du jeton
(`GoogleIdTokenVerifier.Builder(...).setAudience(List.of(clientId))`). Le stocker dans la configuration du back
(variable d'environnement, par exemple `GOOGLE_CLIENT_ID`), pas dans le code.

## 4. Fonctionnement

1. Le script `https://accounts.google.com/gsi/client` est chargé **seulement sur `/auth`, dans le navigateur**
   (`GoogleAuthService`) ; il n'est jamais inclus dans le rendu serveur.
2. L'utilisateur choisit son compte dans la fenêtre Google ; le front reçoit un **jeton d'identité** (`credential`).
3. Le front l'envoie à `POST /api/auth/google { credential }`. Le back vérifie le jeton (signature, `aud`, `iss`,
   expiration, `email_verified`), retrouve ou crée le compte (rôle `ROLE_UTILISATEUR`) et renvoie les jetons
   habituels. **Aucune session n'est créée côté front sans cette réponse.**
4. Le front enregistre la session et redirige exactement comme pour une connexion classique ; au premier passage
   (`nouveauCompte: true`), il propose d'abord l'étape « Vos centres d'intérêt » (`PUT /api/compte/domaines`).

## 5. Vérifier

- Bouton absent : `googleClientId` vide, ou script bloqué par un bloqueur de contenu (un message neutre s'affiche).
- Erreur « origin_mismatch » dans la fenêtre Google : l'origine (protocole, domaine **et** port) n'est pas déclarée
  dans « Origines JavaScript autorisées ». Les changements peuvent mettre quelques minutes à s'appliquer.
- « Ce compte Google n'est pas autorisé » : le back a refusé le jeton (401 ou 403).
- Politique de sécurité du contenu (CSP) en production : autoriser `https://accounts.google.com` dans
  `script-src`, `frame-src` et `connect-src`, et `https://accounts.google.com/gsi/style` dans `style-src`.
