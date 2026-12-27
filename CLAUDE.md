# Nos courses — listes de courses partagées

App React (Vite) servie par un serveur Node (Express + `node:sqlite`) sur Render :
https://coursesadeux.onrender.com (dépôt `devDzign/shared-courses`).

## Fichiers (`src/`)

- `Root.jsx` : vidéo de présentation (`PromoVideo.jsx`, une fois par appareil ; spot `Intro.jsx` si
  elle ne se charge pas), connexion, écran à code
  (`Lock.jsx`, PBKDF2, `lock.js`), prénom, puis `Shell.jsx`.
- `PromoVideo.jsx` : joue `public/promo.mp4` au démarrage et depuis « ? » (son si le navigateur
  le permet, sinon muette avec un bouton « Son »), puis « Entrer le code », « Revoir », « Partager ».
- `Intro.jsx` : spot animé (~20 s, scènes CSS/SVG, sans vidéo), dont une scène « installer sur
  l'écran d'accueil » (masquée une fois installée). Le bouton « ? » le relance. À la fin,
  « Partager la vidéo » envoie `public/promo.mp4` (le spot enregistré, 20 s, 780×1688, musique synthétisée sans droits).
- `Shell.jsx` : routage par `#l-<id>` (accueil des listes ou une liste), notifications de listes.
- `Lists.jsx` : accueil « Mes listes » (filtres, dernière activité, « + » pour créer, encart des
  notifications `PushHint.jsx`).
- `App.jsx` : une liste (titre, statut, total payé, produits, « Dans le caddie », raccourcis et
  champ d'ajout fixés en bas, fiche produit, menu « ⋯ »).
- `Sheet.jsx` : panneau du bas commun (rendu dans `<body>`). `Sync.jsx` : état de synchro.
- `Messages.jsx` + `Thread.jsx` : fil de messages commun à toutes les listes (bouton de l'en-tête
  de l'accueil, bouton flottant dans une liste).
- `notify.js` + `Notifications.jsx` : bandeaux « ce que l'autre vient de changer », « nouveau ».
- `push.js` + `public/sw.js` : notifications sur le téléphone (site Render seulement).
- `catalog.js` (magasins, raccourcis), `lists.js` (statuts, lien, montants), `store.js` (db ou
  localStorage), `remote.js` (API du serveur Node).

## Données

- `lists/<id>` : `{ name, createdAt, status, statusAt, by, paid, paidBy, paidAt }`, statut
  `a-valider|validee|faite`, `paid` = total payé en centimes (0 : non saisi).
- `lists/<id>/items/<slug du nom>` : `{ name, store, qty, addedAt, by, notes: {<id>: {text, by, at}},
  boughtAt, boughtBy }`. `store` vide = n'importe quel magasin. Acheté = `boughtAt` > 0 (l'article
  reste, dans « Dans le caddie »).
- `messages/<id>` : `{ text, by, at }`, 60 au plus (l'auteur efface les plus anciens).
- `config/lock` : `{ salt, hash, len }`, écrit par le propriétaire seul.
- `by` est l'identifiant opaque `user.id()` ; jamais de prénom stocké.

## Tester en local

`npm run dev` (port 5191 via `projects/.claude/launch.json`). En local, chaque onglet a son
propre identifiant : deux onglets jouent les deux téléphones (notifications, « nouveau »).

## Mettre en ligne

Publier une release GitHub (tag `vX.Y.Z` sur la tête de `main`) : le workflow
`.github/workflows/deploiement-release.yml` lance tests et build, puis le Deploy Hook Render
(secret `RENDER_DEPLOY_HOOK`).
