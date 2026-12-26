# Nos courses

Listes de courses partagées à deux, en temps réel, pensées pour le téléphone.
Petite app React publiée comme artefact Claude, sans backend à héberger.

## Fonctionnalités

- **Plusieurs listes**, chacune avec un nom, une date et un statut : *à valider*, *validée*, *faite*.
  On peut filtrer l'accueil par statut et copier le lien direct d'une liste.
- **Produits** : ajout libre ou par raccourcis (fruits et légumes, frais, épicerie…), quantité,
  magasin (Carrefour, Picard, H Market, Boucherie ou « peu importe »). Un produit acheté disparaît
  de la liste. Ajouter deux fois le même produit augmente sa quantité au lieu de créer un doublon.
- **Commentaires** sur chaque produit, et **fil de messages** commun à toutes les listes.
- **Notifications** : un bandeau signale ce que l'autre personne vient de changer, et une pastille
  « nouveau » marque les listes pas encore ouvertes.
- **Écran à code** : l'accès est protégé par un code (dérivé avec PBKDF2) que seul le propriétaire
  définit.

## Stack

- React 19 et Vite 7, sans autre dépendance.
- Données : la base partagée de l'artefact Claude une fois publié, `localStorage` en local.
  Les deux exposent la même interface (`src/store.js`).

## Démarrer en local

```bash
npm install
npm run dev
```

En local, chaque onglet reçoit son propre identifiant : ouvrir deux onglets simule deux téléphones,
ce qui permet de tester les notifications et la pastille « nouveau ». Les données sont synchronisées
entre onglets via `localStorage`.

## Construire

```bash
npm run build     # produit dist/
npm run preview   # sert dist/ pour vérifier le build
```

La configuration Vite utilise `base: './'` : l'artefact sert les fichiers à côté d'`index.html`,
les chemins doivent donc rester relatifs.

## Déploiement

L'app est construite depuis ce dépôt et servie par Render en site statique (blueprint
`render.yaml`) : `npm ci && npm run build`, puis publication de `dist/`. Chaque push sur `main`
redéploie. Adresse Render : https://coursesadeux.onrender.com, domaine : **coursesadeux.fr**.

Mise en place, une seule fois :

1. Sur Render : **New → Blueprint**, choisir ce dépôt. Render lit `render.yaml` et crée le site
   statique `coursesadeux`. Un service créé à la main doit reprendre les mêmes réglages :
   Build Command `npm ci && npm run build`, Publish Directory `dist`.
2. Chez le registrar de `coursesadeux.fr`, ajouter les enregistrements DNS que Render affiche dans
   **Settings → Custom Domains** (en général un `A` pour l'apex et un `CNAME` pour `www`).
3. Attendre la vérification du domaine et le certificat HTTPS, émis automatiquement par Render.

> **Limite actuelle** : les données passent par la base de l'artefact Claude (`src/store.js`).
> Hors claude.ai, elle n'existe pas et l'app affiche « La liste n'est pas joignable ici ».
> Pour fonctionner sur Render, l'app a besoin de son propre backend de données.

## Structure

| Fichier | Rôle |
|---------|------|
| `src/Root.jsx` | Connexion, écran à code (`Lock.jsx`, `lock.js`), puis l'app |
| `src/Shell.jsx` | Routage par `#l-<id>` : accueil des listes ou une liste |
| `src/Lists.jsx` | Accueil : créer une liste, filtrer par statut |
| `src/App.jsx` | Une liste : produits, raccourcis, fiche produit, commentaires |
| `src/Messages.jsx`, `src/Thread.jsx` | Fil de messages commun |
| `src/notify.js`, `src/Notifications.jsx` | Bandeaux de notification et pastilles |
| `src/catalog.js` | Magasins et raccourcis |
| `src/lists.js` | Statuts et lien d'une liste |
| `src/store.js` | Accès aux données (base partagée ou `localStorage`) |

## Modèle de données

| Chemin | Contenu |
|--------|---------|
| `lists/<id>` | `{ name, createdAt, status, statusAt, by }` |
| `lists/<id>/items/<produit>` | `{ name, store, qty, addedAt, by, notes }` |
| `messages/<id>` | `{ text, by, at }`, les 60 derniers sont gardés |
| `config/lock` | `{ salt, hash, len }`, écrit par le propriétaire seul |

`by` est un identifiant opaque : aucun prénom n'est stocké dans les données.
