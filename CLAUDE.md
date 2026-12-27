# Nos courses — listes de courses partagées

App React (Vite) servie comme artefact Claude : https://claude.ai/artifact/ACW11G2wDQUXPDyntXbLf4
(slug `4a7d4d24-c646-48ff-a19c-a6b8b8459f9b`).

Capacités déclarées (à garder telles quelles à chaque republication) :
`db` avec la règle `{path:"config", read:"view", write:"owner"}`, `ui: {claims:"all"}`,
`user: {scopes:["profile"]}` (prénoms dans les commentaires et les notifications).

## Fichiers (`src/`)

- `Root.jsx` : connexion, puis écran à code (`Lock.jsx`, PBKDF2, `lock.js`), puis `Shell.jsx`.
- `Shell.jsx` : routage par `#l-<id>` (accueil des listes ou une liste), notifications de listes.
- `Lists.jsx` : accueil (créer, filtrer par statut, pastille « nouveau »).
- `HowTo.jsx` : encart « Voir comment ça marche » sous l'en-tête de l'accueil ; il montre en direct,
  via `claude.use("embed")`, l'un des deux films Motion au choix (« Le spot » par défaut, ou « Le tuto ») :
  - le spot « Nos courses — le spot », 22 s (https://claude.ai/artifact/G8E1UKMMUdBJXh3NEUBKUq,
    slug `7a7b4d86-2f5d-4ee4-ad1e-785eb9373276`) ;
  - le tuto « Nos courses, à deux », une minute (https://claude.ai/artifact/42Y8NCdkKbiLxb4RPgTKoo,
    slug `188257aa-2a57-4c5d-93d4-232e9a0c39e2`).
  Ouvert à la première visite, puis tel que laissé sur l'appareil, avec le film choisi
  (préférences `liste-courses:film` et `liste-courses:film-choix`). Chaque personne doit avoir accès
  aux deux films (les partager).
- `App.jsx` : une liste (nom modifiable, date, statut, « Copier le lien », raccourcis, produits,
  fiche produit avec magasin + commentaires, guide en 3 étapes quand elle est vide).
- `Messages.jsx` + `Thread.jsx` : fil de messages commun à toutes les listes, panneau du bas.
- `notify.js` + `Notifications.jsx` : bandeaux « ce que l'autre vient de changer », « nouveau ».
- `catalog.js` (magasins, raccourcis), `lists.js` (statuts, lien), `store.js` (db ou localStorage).

## Données

- `lists/<id>` : `{ name, createdAt, status, statusAt, by }`, statut `a-valider|validee|faite`.
- `lists/<id>/items/<slug du nom>` : `{ name, store, qty, addedAt, by, notes: {<id>: {text, by, at}} }`.
  `store` vide = n'importe quel magasin. Acheté = document supprimé.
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
   Garder le contrat d'exécution à jour (`contract`, au moins 0.2.112) : sans lui, l'encart vidéo ne
   s'affiche pas.
4. Mettre à jour la balise `claude:search` d'`index.html` si le contenu change.
