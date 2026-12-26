# Nos courses

Listes de courses partagées à deux, en temps réel, pensées pour le téléphone.
Petite app React, servie par Render, avec Supabase pour les données partagées.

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
- Données : Supabase sur le site (`src/supabase.js`), la base de l'artefact quand la page tourne
  dans claude.ai, `localStorage` en local. Les trois exposent la même interface (`src/store.js`).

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

Le site est autonome : construit depuis ce dépôt, servi par Render en site statique
(`render.yaml`), avec Supabase pour les données partagées et le temps réel.

- Adresse Render : https://coursesadeux.onrender.com, domaine : **coursesadeux.fr**.
- **Une release GitHub publiée = une mise en ligne.** Render n'a pas d'auto-deploy : le workflow
  `.github/workflows/deploiement-release.yml` construit l'app, vérifie que le tag est la tête de
  `main`, puis appelle le Deploy Hook de Render.

### Mise en place, une seule fois

**Supabase**

1. Créer un projet sur supabase.com.
2. **Authentication → Sign In / Providers** : activer **Allow anonymous sign-ins**.
3. **SQL Editor** : coller et exécuter `supabase/schema.sql` (il peut être relancé).
4. **Project Settings → API** : noter l'URL du projet et la clé `anon` (publique par conception,
   les droits sont portés par les règles du schéma).

**Render** (service `coursesadeux`)

1. **Settings** : Build Command `npm ci && npm run build`, Publish Directory `dist`,
   **Auto-Deploy : Off**, et aucune règle dans Redirects/Rewrites.
2. **Environment** : `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.
3. **Settings → Deploy Hook** : copier l'URL.
4. **Custom Domains** : ajouter `coursesadeux.fr` et `www.coursesadeux.fr`, puis créer chez le
   registrar les enregistrements DNS affichés.

**GitHub** (Settings → Secrets and variables → Actions)

- Secret `RENDER_DEPLOY_HOOK` : l'URL du Deploy Hook.
- Variables (facultatives, pour que le build de contrôle soit identique) : `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_ANON_KEY`.

### Publier une version

Sur GitHub : **Releases → Draft a new release**, tag `vX.Y.Z` sur `main`, **Publish release**.

### Sécurité

- Chaque appareil ouvre une session anonyme Supabase et donne son prénom une fois.
- Le code d'accès est la vraie protection : son empreinte PBKDF2 n'est jamais lisible, le serveur
  la compare et n'ouvre les données qu'aux appareils qui ont tapé le bon code (10 échecs par
  appareil ou 50 au total en 10 minutes bloquent les essais).
- Le premier appareil qui choisit le code en est le propriétaire ; lui seul peut le changer, et
  un nouveau code oblige les autres appareils à le retaper.

### En local

Sans `.env.local`, l'app utilise `localStorage`. Pour tester contre Supabase, copier
`.env.example` en `.env.local` et le remplir.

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
| `src/store.js` | Choix du stockage et stockages artefact / `localStorage` |
| `src/supabase.js` | Stockage Supabase (données, temps réel, code d'accès, prénoms) |
| `supabase/schema.sql` | Tables, règles d'accès et fonctions Supabase |

## Modèle de données

| Chemin | Contenu |
|--------|---------|
| `lists/<id>` | `{ name, createdAt, status, statusAt, by }` |
| `lists/<id>/items/<produit>` | `{ name, store, qty, addedAt, by, notes }` |
| `messages/<id>` | `{ text, by, at }`, les 60 derniers sont gardés |
| `config/lock` | `{ salt, hash, len }`, écrit par le propriétaire seul |

`by` est un identifiant opaque. Sur le site, les prénoms vivent dans la table `profiles` de
Supabase, lisible seulement par les appareils qui ont le code.
