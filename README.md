# Nos courses

Listes de courses partagées à deux, en temps réel, pensées pour le téléphone.
Petite app React servie par un serveur Node sur Render (offre gratuite), avec une base SQLite.

## Fonctionnalités

- **Vidéo de présentation** de 20 s jouée à la première ouverture, avant le code
  (`public/promo.mp4`, format téléphone, musique originale) : l'app à deux et comment l'installer.
  Le bouton « ? » la relance ; à la fin, « Partager la vidéo » l'envoie par WhatsApp, Messages, etc.
  Le lien « Voir comment » du bandeau d'installation ouvre le spot animé sur la scène d'installation.
- **Plusieurs listes**, chacune avec un nom, une date et un statut : *à valider*, *validée*, *faite*.
  On peut filtrer l'accueil par statut et copier le lien direct d'une liste.
- **Produits** : ajout libre ou par raccourcis (fruits et légumes, frais, épicerie…), quantité,
  magasin (Carrefour, Picard, H Market, Boucherie ou « peu importe »). Un produit coché passe dans
  « Dans le caddie », barré, et peut être remis dans la liste. Ajouter deux fois le même produit
  augmente sa quantité au lieu de créer un doublon.
- **Total payé** : le montant du ticket de caisse, noté sur la liste (proposé quand on la passe en
  « Courses faites ») et affiché sur l'accueil.
- **Commentaires** sur chaque produit, et **fil de messages** commun à toutes les listes.
- **Notifications** : un bandeau signale ce que l'autre personne vient de changer, et une pastille
  « nouveau » marque les listes pas encore ouvertes.
- **Notifications sur le téléphone** (Web Push), même l'app fermée, pour l'important seulement : un
  message, une liste créée, validée ou faite. On les active depuis l'accueil. Sur iPhone, il faut
  iOS 16.4 ou plus et l'app installée sur l'écran d'accueil.
- **Style clair et épuré**, mode sombre automatique.
- **Installable comme une app** : sur iPhone, Safari → Partager → « Sur l'écran d'accueil »
  (un bandeau l'explique) ; sur Android, Chrome propose l'installation. L'app s'ouvre alors en
  plein écran, avec son icône.
- **Écran à code** : l'accès est protégé par un code (dérivé avec PBKDF2) que seul le propriétaire
  définit.

## Stack

- React 19 et Vite 7 pour l'app.
- Serveur Node 22 (Express) : sert le site et l'API, temps réel par Server-Sent Events.
- Base SQLite intégrée à Node (`node:sqlite`, aucune dépendance native).
- Le même code tourne aussi en local sans serveur (`localStorage`) : `src/store.js` choisit le
  stockage, tous exposent la même interface.

## Démarrer en local

```bash
npm install
npm run dev        # l'app seule, données en localStorage
```

En `localStorage`, chaque onglet reçoit son propre identifiant : deux onglets simulent deux
téléphones (notifications, pastille « nouveau »).

Pour tester avec le vrai serveur, dans un second terminal :

```bash
npm run server     # API sur le port 3000, base dans ./data/
```

Vite relaie alors `/api` vers le serveur. Deux fenêtres de navigation privée jouent les deux
téléphones (chacune a son cookie de session).

Tests de l'API : `npm test`.

## Construire et lancer comme en production

```bash
npm run build      # produit dist/
npm start          # sert dist/ et l'API sur http://localhost:3000
```

## Déploiement

Render, service web `coursesadeux` décrit par `render.yaml` : `npm ci && npm run build`, puis
`npm start`. Offre gratuite, sans disque : la base SQLite (`./data/courses.sqlite`) est effacée à
chaque redémarrage, mise en veille (après 15 minutes sans visite) ou déploiement. Il faut alors
refaire le code d'accès et les listes.

- Adresse : https://coursesadeux.onrender.com
- **Une release GitHub publiée = une mise en ligne.** Render n'a pas d'auto-deploy : le workflow
  `.github/workflows/deploiement-release.yml` lance les tests, construit l'app, vérifie que le
  tag est la tête de `main`, puis appelle le Deploy Hook de Render.
- Coût : gratuit. Le premier accès après une mise en veille prend une trentaine de secondes.
- Pour garder les données : passer sur l'offre Starter (7 $/mois) avec un disque de 1 Go
  (≈ 0,25 $/mois) monté sur `/var/data`, et `DATA_DIR=/var/data` dans `render.yaml`.

### Mise en place, une seule fois

1. Render : **New → Blueprint**, choisir ce dépôt, **Apply**. Le service et ses variables (`NODE_ENV`, `DATA_DIR`) sont créés depuis `render.yaml`.
2. Render, dans le service : **Settings → Deploy Hook**, copier l'URL.
3. GitHub, **Settings → Secrets and variables → Actions** : secret `RENDER_DEPLOY_HOOK`.

### Publier une version

GitHub : **Releases → Draft a new release**, tag `vX.Y.Z` sur `main`, **Publish release**.

### Sécurité

- Chaque appareil reçoit un cookie de session (HttpOnly, SameSite=Strict) et donne son prénom une
  fois. Les écritures exigent en plus l'en-tête `X-Courses`.
- Le code d'accès est la vraie protection : son empreinte PBKDF2, calculée sur l'appareil, n'est
  jamais renvoyée ; le serveur la compare et n'ouvre les données qu'aux appareils qui ont tapé le
  bon code (10 échecs par appareil ou 50 au total en 10 minutes bloquent les essais).
- Le premier appareil qui choisit le code en est le propriétaire ; lui seul peut le changer, et
  un nouveau code oblige les autres appareils à le retaper.

### Notifications (Web Push)

Rien à configurer : au premier démarrage, le serveur génère ses clés VAPID et les garde dans la
base (table `settings`). Pour les fixer soi-même (elles survivent alors à une base vide), définir
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (générées par `npx web-push generate-vapid-keys`) et,
au besoin, `VAPID_SUBJECT` (l'adresse du site par défaut). Si les clés changent, les téléphones
se réabonnent d'eux-mêmes à leur prochaine ouverture. Sans disque, des clés fixées dans
**Environment** évitent ce réabonnement après chaque redémarrage.

### Sauvegarde

Aucune sur l'offre gratuite. Avec un disque, la base est le fichier `/var/data/courses.sqlite` et
Render prend un instantané quotidien (restauration depuis **Disks** dans le service).

## Structure

| Fichier | Rôle |
|---------|------|
| `src/Root.jsx` | Présentation, connexion, écran à code (`Lock.jsx`, `lock.js`), prénom, puis l'app |
| `src/PromoVideo.jsx` | Lecteur de la vidéo de présentation au démarrage |
| `src/Intro.jsx` | Spot de présentation animé (scènes en CSS et SVG), partage de la vidéo |
| `src/Sheet.jsx`, `src/Sync.jsx` | Panneau du bas commun, état de la synchronisation |
| `src/push.js`, `src/PushHint.jsx`, `public/sw.js` | Notifications sur le téléphone (abonnement, service worker) |
| `src/Shell.jsx` | Routage par `#l-<id>` : accueil des listes ou une liste |
| `src/Lists.jsx` | Accueil « Mes listes » : filtres, dernière activité, création |
| `src/App.jsx` | Une liste : produits, caddie, total payé, raccourcis, fiche produit |
| `src/Messages.jsx`, `src/Thread.jsx` | Fil de messages commun |
| `src/notify.js`, `src/Notifications.jsx` | Bandeaux de notification et pastilles |
| `src/InstallHint.jsx`, `src/pwa.css` | Bandeau d'installation iPhone, marges de l'encoche |
| `public/` | Manifeste, icônes de l'app, favicon, vidéo de promotion |
| `src/catalog.js` | Magasins et raccourcis |
| `src/lists.js` | Statuts et lien d'une liste |
| `src/store.js` | Choix du stockage (serveur ou `localStorage`) |
| `src/remote.js` | Client de l'API du serveur (données, temps réel, code d'accès, prénoms) |
| `server/app.js` | API, sessions, code d'accès, temps réel, service du site |
| `server/db.js` | Base SQLite et tables |
| `server/push.js` | Envoi des notifications (clés VAPID, `web-push`) |
| `test/server.test.js`, `test/push.test.js` | Tests de l'API et des notifications (`npm test`) |

## Modèle de données

| Chemin | Contenu |
|--------|---------|
| `lists/<id>` | `{ name, createdAt, status, statusAt, by, paid, paidBy, paidAt }` (`paid` en centimes) |
| `lists/<id>/items/<produit>` | `{ name, store, qty, addedAt, by, notes, boughtAt, boughtBy }` (acheté : `boughtAt` > 0) |
| `messages/<id>` | `{ text, by, at }`, les 60 derniers sont gardés |
| `config/lock` | `{ salt, hash, len }`, écrit par le propriétaire seul |

`by` est un identifiant opaque. Sur le site, les prénoms vivent dans la table `devices` du
serveur et ne sont lus que par les appareils qui ont le code.
