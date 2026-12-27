# Nos courses — listes de courses partagées

App React (Vite) servie comme artefact Claude : https://claude.ai/artifact/ACW11G2wDQUXPDyntXbLf4
(slug `4a7d4d24-c646-48ff-a19c-a6b8b8459f9b`).

Capacités déclarées (à garder telles quelles à chaque republication) :
`db` avec la règle `{path:"config", read:"view", write:"owner"}`, `ui: {claims:"all"}`,
`user: {scopes:["profile"]}` (prénoms dans les commentaires et les notifications).

## Fichiers (`src/`)

- `Root.jsx` : présentation (`Intro.jsx`, une fois par appareil), connexion, écran à code
  (`Lock.jsx`, PBKDF2, `lock.js`), prénom, puis `Shell.jsx`.
- `Intro.jsx` : spot animé (~20 s, scènes CSS/SVG, sans vidéo), dont une scène « installer sur
  l'écran d'accueil » (masquée une fois installée et dans claude.ai). Le bouton « ? » le relance.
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

## Mettre à jour l'artefact

1. `npm run build` (les noms des fichiers de `dist/assets/` changent à chaque build).
2. Si une capacité s'ajoute : `declare_capabilities` d'abord, puis publier.
3. `publish_files` avec `slug`, `base_version` (via `get_artifact`), `mode: "replace"`, et les
   fichiers de `dist/` : `index.html` et `assets/<fichiers>`.
4. Mettre à jour la balise `claude:search` d'`index.html` si le contenu change.
