# Refonte du parcours et du design de « Nos courses »

Date : 27 décembre 2026. Statut : à valider (questions de la relecture tranchées).

## Intention

L'app doit avoir l'air **moderne** et aller **droit au but**. Aujourd'hui l'accueil est trop chargé :
- un grand bandeau rouge ;
- un encart vidéo ;
- le formulaire de création ;
- les filtres ;
- puis seulement les listes.

On veut voir ses listes tout de suite.

La présentation de l'app (aujourd'hui les deux films claude.ai de l'encart « Voir comment ça marche ») passe **avant l'authentification**, sous la forme d'une présentation animée intégrée à l'app. Les films ne sont pas lisibles hors de claude.ai, sur le site Render.

L'app sert à deux personnes d'un même foyer, sur iPhone (installée sur l'écran d'accueil) et sur ordinateur.

## Objectifs

- Arriver sur ses listes en un écran, une fois l'app configurée.
- Présenter l'app à la première ouverture sur un appareil, sans fichier vidéo.
- Donner à tous les écrans un même style clair et épuré.

## Hors périmètre

- Les données, le serveur Node/SQLite, `store.js`, `remote.js`, `server/` et les tests serveur ne changent pas.
- Le partage d'une liste ne change pas (lien copié).
- Le code d'accès et le prénom gardent leur fonctionnement : PBKDF2, propriétaire, limite d'essais.
- Pas de nouvelle fonctionnalité métier.

## À éviter (échec même si « ça marche »)

- **Perdre une fonction qui existe aujourd'hui.** La liste complète est plus bas, dans la section « Fonctions à garder ».
- **Un accueil de nouveau encombré** par de la décoration ou des encarts.
- **Ajouter une librairie d'interface, Tailwind ou une dépendance d'animation.**
- **Un mode sombre cassé** ou illisible.

## Contraintes

- React 19 + Vite 7.
- CSS simple : une feuille `src/styles.css` avec des variables et `light-dark()`, plus `src/pwa.css`.
- La même app tourne dans trois environnements :
  - le site Render (serveur Node) ;
  - le développement local (`localStorage`) ;
  - l'artefact claude.ai (`window.claude`).
  - Elle doit rester utilisable dans les trois.
- iPhone en mode installé : zones sûres (`env(safe-area-inset-*)`). Le clavier ne doit pas masquer le champ d'ajout fixé en bas.
- Barre d'état iPhone : elle passe de `black-translucent` à `default`. Avec `black-translucent`, l'heure et la batterie s'écrivent en blanc par-dessus le contenu, et deviendraient illisibles sur le fond clair. Ce passage implique trois changements :
  - adapter `index.html` : la balise `apple-mobile-web-app-status-bar-style`, et une balise `theme-color` claire ou sombre selon le thème (avec `media`) ;
  - revoir le décalage haut de `pwa.css` ;
  - garder la couleur rouge du manifeste pour l'icône et l'écran de lancement.
  (Choix du builder, à la suite de la relecture.)
- Le travail en cours de l'utilisateur est commité (`27fd195`) : la refonte part de là.

## Approches envisagées

1. **Refaire les écrans et la feuille de style sur place (retenue).** On réécrit les composants d'écran et `styles.css` dans le nouveau style et on ajoute un composant pour le carrousel. La couche de données reste intacte. C'est le moins de changements pour le résultat voulu, sans dépendance.
2. **Librairie d'interface ou Tailwind** : écartée. Il faudrait réécrire tout le style, ajouter des dépendances et changer la chaîne de build, pour cinq écrans.
3. **Garder l'ancien design à côté, avec un bouton pour choisir** : écartée. Deux styles à maintenir pour une app à deux personnes.

L'utilisateur a choisi l'approche 1.

## Parcours (décidé)

```
1ʳᵉ ouverture sur l'appareil :  Présentation (4 écrans) → Code → Prénom → Mes listes → Une liste
Ensuite :                                               Mes listes → Une liste
```

Ce que chaque écran devient quand l'appareil n'est pas configuré :
- **Code** : il n'apparaît que si l'appareil n'est pas déjà membre, comme aujourd'hui.
- **Prénom** : il n'apparaît que si le prénom manque, comme aujourd'hui (`store.myName`).
- **Présentation** : elle ne s'affiche qu'une fois par appareil, même si l'appareil a déjà le code. Elle est mémorisée dans une préférence locale, `liste-courses:presentation-vue`.

L'appareil de quelqu'un qui utilise déjà l'app n'a pas cette préférence : il voit donc la présentation **une fois** après la mise à jour. Si cela gêne, il suffit de toucher « Passer ».

## Style (décidé : B « Clair épuré »)

Ce style vaut pour tous les écrans :
- fond clair (`#fbfaf8` environ) ;
- cartes blanches ;
- grands titres en gras ;
- listes groupées façon iOS : lignes séparées par un filet, coins arrondis ;
- le rouge tomate (`#e0391d`) en **accent seulement** : bouton « + », états actifs, pastille « nouveau » ;
- plus de grand bandeau rouge.

La police reste Outfit.

**Choix du builder, à valider à la lecture** :
- Le **mode sombre automatique** est conservé et décliné dans ce style, comme aujourd'hui avec `light-dark()`. Les réglages `data-theme` existants restent valides.

## Écran 1 — Présentation (décidé : A, carrousel)

Il y a quatre écrans, qu'on fait défiler d'un geste ou avec des points cliquables. Un bouton **« Passer »** est en haut à droite.

| # | Titre | Idée de l'animation |
|---|-------|---------------------|
| 1 | Vos courses, à deux | deux téléphones qui affichent la même liste |
| 2 | Ajoutez d'un tap | un raccourci touché qui entre dans la liste |
| 3 | Au magasin, cochez | un produit coché qui disparaît |
| 4 | Toujours au courant | une notification « Sam a ajouté du pain » |

Comportement :
- Le dernier écran porte le bouton **« Entrer le code »**, qui mène à l'écran du code.
- « Passer » mène au même écran.
- Les animations sont en CSS et en SVG, dans l'app, sans fichier vidéo ni image lourde.
- Avec `prefers-reduced-motion`, les animations sont remplacées par des images fixes.

**Choix du builder, à valider à la lecture** :
- Un **bouton « ? »** dans l'en-tête de « Mes listes » rouvre la présentation à tout moment.
- Ouverte de cette façon, la présentation finit sur **« C'est parti »** et revient à l'accueil, sans redemander le code.

## Écran 2 — Code et prénom (décidé : refaits en clair)

Ces écrans restent le même formulaire : saisie du code, création du code par le premier appareil, erreurs, attente de 60 s après trop d'essais. Seul l'habillage change :
- fond clair ;
- logo ;
- titre ;
- champ et bouton dans le nouveau style.

## Écran 3 — Mes listes (décidé : B « Clair épuré »)

```
 Bonjour Léa                (💬 2) (?) (🔒)
 Mes listes
 [Toutes] [À valider] [Validée] [Faites]

 ┌──────────────────────────────────────┐
 │ 🧺 Courses du week-end       ● ›     │
 │    12 produits · À valider            │
 │    Sam a ajouté il y a 2 min          │
 ├──────────────────────────────────────┤
 │ 🧺 Anniversaire                ›     │
 │    4 produits · Validée               │
 └──────────────────────────────────────┘
                                   ( + )
```

Contenu de l'écran :
- **En-tête** : « Bonjour <prénom> » (ou « Bonjour » seul sans prénom), un grand titre « Mes listes », puis trois boutons :
  - **« 💬 N »** (décidé) : il ouvre le fil de messages commun en panneau du bas. N est le nombre de messages non lus ; sans message non lu, l'icône s'affiche seule ;
  - « ? » pour la présentation ;
  - « Verrouiller », réduit à une icône cadenas.
  - La carte Messages actuelle de l'accueil disparaît au profit de ce bouton.
- **Indicateur de synchro** : il n'apparaît que lorsqu'il y a un souci (« Synchro lente… », « Hors ligne », « Mode local »). Quand tout est synchronisé, rien ne s'affiche.
- **Filtres par statut** : des pastilles qui défilent horizontalement. Le choix est mémorisé (`liste-courses:filtre`), comme aujourd'hui.
- **Listes** : une liste groupée. Chaque ligne affiche :
  - le nom ;
  - le nombre de produits ;
  - le statut ;
  - un point rouge quand il y a du nouveau ;
  - la ligne de dernière activité.
- **Création** : un bouton « + » flottant ouvre un panneau du bas avec le champ du nom. Le formulaire du haut disparaît.
- **États particuliers** : une liste vide garde un encart d'accueil sobre (« Créez votre première liste »). Pendant le chargement, des lignes fantômes s'affichent.
- **Bandeau d'installation iPhone** : `InstallHint` reste, restylé.

**Ligne de dernière activité.** Choix du builder : elle se calcule sans changer les données, à partir du plus récent de ces trois événements :
- un produit ajouté (`addedAt`, `by`) ;
- un commentaire (`notes.*.at`, `by`) ;
- le statut changé (`statusAt`, `by`).

On affiche « <Prénom> a ajouté / commenté / changé le statut · il y a X » et « Vous » quand c'est soi. Les noms passent par `people.js`.

Un achat n'est pas compté, car un produit acheté est supprimé et n'en laisse aucune trace. Quand rien d'autre n'existe, la ligne affiche « Créée le <date> ».

**Pas de barre de progression.** C'est un écart avec la maquette : un produit acheté est supprimé, il n'y a donc rien à quoi rapporter un avancement. Le nombre de produits restants la remplace.

## Écran 4 — Une liste (décidé : A « Une seule liste »)

```
 ‹ Mes listes                  ↗   ⋯
 Courses du week-end
 [● À valider ▾]  12 produits
 [Tout] [Carrefour] [Picard] [H Market] [Boucherie]

 ○  Tomate ×2        [Carrefour]  💬
 ○  Pain             [Peu importe]   NOUVEAU · Sam
 ○  Steak haché      [Boucherie]
                        ( 💬 Messages · 2 )
 ─────────────────────────────────────
 [🍅 Tomate] [🥕 Carotte] [🧅 Oignon] …  →
 [ Ajouter un produit…            ] (+)
```

Contenu de l'écran :
- **En-tête compact** :
  - « ‹ Mes listes » pour revenir ;
  - « ↗ » pour copier le lien de la liste, avec le toast actuel ;
  - « ⋯ », un menu avec « Renommer », « Supprimer la liste » (avec confirmation) et « Verrouiller ».
- **Titre et statut** : le grand titre de la liste, puis une pastille de statut qui ouvre le choix « À valider / Validée / Courses faites », et le nombre de produits.
- **Filtre « Je suis chez »** : il est conservé, sous forme de pastilles de magasin juste sous le statut.
- **Produits** : une seule liste, sans regroupement. Chaque ligne contient :
  - une case ronde (acheté) ;
  - le nom et la quantité ;
  - l'étiquette du magasin, en couleur (`catalog.js`) ;
  - l'icône commentaire s'il y a des notes ;
  - « NOUVEAU · <prénom> » quand le produit est nouveau.
  - **La quantité sur la ligne (décidé)** : « – 2 + » en petit, à droite, dès que la quantité dépasse 1 ; un seul geste au magasin. À 1, la ligne n'affiche pas de boutons : on passe à 2 depuis la fiche produit (+), ou en ajoutant le produit une seconde fois (fusion).
- **Fiche produit** : toucher un produit ouvre un **panneau du bas**. On y trouve le magasin, la quantité et les commentaires.
- **Ajout** : le champ est **fixé en bas** et reste au-dessus du clavier. Les raccourcis forment une rangée de pastilles qui défile au-dessus du champ.
- **Messages** : un bouton flottant « 💬 Messages · N », où N est le nombre de messages non lus. Il ouvre le fil commun (`Messages.jsx`, `Thread.jsx`) en panneau du bas, le même que depuis l'accueil. `Messages.jsx` devient donc un bouton (en-tête ou flottant) plus un panneau, au lieu d'une carte.
- **Liste vide** : le guide en 3 étapes reste, en version sobre.
- **Liste faite** : l'état « Courses faites » est conservé.

## Fonctions à garder (vérification)

Chaque point existe aujourd'hui et doit exister après :
- **Statuts et filtres** : filtre par statut, choix mémorisé.
- **Listes** : créer une liste, la renommer, la supprimer avec confirmation.
- **Statut d'une liste** : le changer, avec la notification à l'autre.
- **Partage** : copier le lien de la liste.
- **Magasins** : le filtre « Je suis chez ».
- **Produits** :
  - les ajouter par saisie ou par raccourci ;
  - les fusionner (Tomate ×2) ;
  - changer la quantité ;
  - cocher acheté, ce qui les supprime, avec le délai actuel ;
  - leur choisir un magasin et les commenter.
- **Nouveautés** : les pastilles « nouveau » (produits, commentaires, statut), calculées comme aujourd'hui (`notify.js`, `seenAt`, `markSeen`).
- **Notifications** : les bandeaux de notification (`Notifications.jsx`).
- **Messages** : le fil commun, accessible depuis l'accueil et depuis chaque liste, avec le compteur de non-lus.
- **Accès** : « Verrouiller » ; le code, le prénom et l'attente après trop d'essais.
- **Retours à l'utilisateur** :
  - les toasts ;
  - les messages d'erreur (quota, indisponible, lecture seule) ;
  - les états de synchronisation ;
  - l'écran « Cette liste n'existe plus ».
- **Environnements** : le bandeau d'installation iPhone et l'état rechargé à chaud de l'artefact (`claude.hot`).
- **Thème** : le mode sombre.

## Fichiers concernés

- **Nouveaux** : `src/Intro.jsx` (le carrousel) et `src/Sheet.jsx` (un panneau du bas commun, s'il simplifie les trois panneaux).
- **Réécrits pour l'affichage** : `Lists.jsx`, `App.jsx`, `Lock.jsx` (habillage), `Root.jsx` (écran du prénom, insertion de la présentation), `Messages.jsx`, `Thread.jsx`, `InstallHint.jsx`, `styles.css`, `pwa.css`, et `icons.jsx` pour les icônes manquantes (« ? », partage, menu).
- **Supprimé** : `HowTo.jsx`, avec ses styles et ses préférences `liste-courses:film*`.
- **Documentation** : `CLAUDE.md` (section `HowTo` remplacée par la présentation, contrat d'exécution), la balise `claude:search` d'`index.html` (les vidéos disparaissent, la présentation apparaît) et le `README.md` si besoin.
- **Inchangés** : `store.js`, `remote.js`, `lists.js`, `catalog.js`, `notify.js`, `people.js`, `lock.js`, `server/`, `test/`.

## Artefact claude.ai

Choix du builder, confirmé à la relecture : la présentation remplace aussi les films dans l'artefact, pour qu'il n'y ait qu'une version de l'app. L'artefact est republié après la refonte, en suivant `CLAUDE.md`. Cela entraîne quatre changements :
- retirer de `CLAUDE.md` l'exigence « contrat au moins 0.2.112 », qui ne servait qu'à l'encart vidéo ;
- décrire la présentation dans `CLAUDE.md` ;
- mettre à jour la balise `claude:search` ;
- noter que les deux films claude.ai ne sont plus utilisés par l'app (ils restent en ligne, rien n'est supprimé).

## Laissé au builder

- Les animations exactes de la présentation, les durées et l'ordre des transitions.
- Les teintes exactes du mode sombre, les ombres, les rayons et les espacements, dans l'esprit de la maquette B.
- La forme exacte du menu « ⋯ » et du choix de statut : feuille du bas ou menu ancré.
- Le découpage en composants, et l'usage ou non d'un `Sheet.jsx` commun.
- Le geste de balayage du carrousel : défilement CSS par accroche (`scroll-snap`) recommandé.
- Le libellé du dernier écran quand l'appareil a déjà le code : « C'est parti » plutôt que « Entrer le code ».
- Ce que montre la présentation pendant la connexion au serveur : elle peut s'afficher sans attendre, puisqu'elle ne dépend pas des données.
- Les compteurs éventuels dans les pastilles de filtre, et la place exacte des éléments flottants (« + », « Messages », bandeau d'installation).

## Vérification attendue

- `npm test` et `npm run build` passent.
- Un parcours complet dans deux navigateurs isolés contre `npm start` :
  - présentation, code, prénom, création d'une liste ;
  - ajout, fusion, magasin, commentaire, achat ;
  - message ;
  - réception en direct sur l'autre appareil.
- Une émulation iPhone : zones sûres, champ d'ajout au-dessus du clavier, bandeau d'installation.
- Un passage en mode sombre et avec `prefers-reduced-motion`.

## Ajout du 27 décembre : spot de promotion, articles achetés gardés, somme payée

Ces demandes sont arrivées pendant la réalisation, et l'utilisateur les a validées une à une.

### Le spot remplace le carrousel (décidé)

La présentation devient un **spot animé** qui défile seul, en 20 secondes environ, toujours sans fichier vidéo.

Les scènes, dans l'ordre :
1. logo « Nos courses » ;
2. deux téléphones et une même liste ;
3. un raccourci touché ;
4. un produit coché ;
5. une notification ;
6. « Nos courses, à deux. », avec le bouton final.

Les contrôles :
- des barres de progression façon « stories » ;
- un tap à droite ou à gauche pour avancer ou reculer, un appui long pour mettre en pause ;
- « Passer ».

Le reste ne change pas :
- le spot s'affiche une fois par appareil, avant le code ;
- le bouton « ? » le relance ;
- avec `prefers-reduced-motion`, il ne défile pas seul et les images restent fixes ; on avance au tap.

### Articles achetés gardés (décidé)

Un article coché **n'est plus supprimé** : il reçoit `boughtAt` (horodatage) et `boughtBy`. Dans la liste, les articles cochés passent dans une section repliable « Dans le caddie · N », barrés. Toucher le rond d'un article de cette section le remet dans la liste ; c'est aussi ce que fait « Annuler » dans le toast.

Le reste du comportement :
- **Compteurs** : le nombre de produits et les compteurs de l'accueil ne comptent que les articles restants. L'accueil affiche aussi « 3/12 achetés » quand il y a des achats.
- **Ajout d'un article déjà acheté** : il revient dans la liste avec une quantité de 1.
- **Notifications** : « <Prénom> a mis X dans le caddie » est détecté sur le passage de `boughtAt` à une valeur, et non plus sur une suppression.
- **Suppression de la liste** : elle supprime aussi les articles achetés.
- **Anciennes données** : les listes existantes n'ont pas de `boughtAt`. Rien n'est à migrer.

### Somme payée : un total par liste (décidé)

La liste porte `paid` (en centimes, entier), `paidBy` et `paidAt`. Une ligne **« Total payé »** sous l'en-tête de la liste permet de saisir le montant, avec un clavier numérique et une virgule. Le montant est modifiable et peut être effacé.

Où le montant apparaît :
- **Passage en « Courses faites »** : le panneau du statut propose aussitôt de saisir le total, sans l'imposer.
- **Accueil** : la ligne de la liste affiche le montant (« 87,40 € »).

### Ce que ces ajouts touchent

- **Le serveur et `remote.js` ne changent pas.** `PATCH` fusionne déjà les champs, et `null` efface `boughtAt`.
- **Modifiés** : `catalog.js` (`toItem` lit `boughtAt` et `boughtBy`), `lists.js` (`toList` lit `paid`), `notify.js` (achat détecté) et `CLAUDE.md` (modèle de données).

## Ajout : notifications sur le téléphone (Web Push)

Décidé : seuls quatre événements font sonner le téléphone de l'autre :
- **un message** : « Sam : Je passe chez Picard ce soir » ;
- **une liste validée** : « Sam a validé « Courses du week-end » » ;
- **une liste faite** : « Sam a fini « Courses du week-end » », avec le total payé s'il est saisi ;
- **une nouvelle liste** : « Sam a créé « Anniversaire » ».

Rien d'autre ne fait sonner le téléphone : ni les ajouts, ni les achats, ni les commentaires.

### Conditions

L'iPhone doit être sous iOS 16.4 ou plus récent, avec l'app installée sur l'écran d'accueil. Sur Android et sur ordinateur, le navigateur suffit.

Dans l'artefact claude.ai et en mode local, il n'y a pas de notifications : le bouton est caché.

### Approche (une seule sensée)

On utilise le Web Push standard : un *service worker*, des clés VAPID et la bibliothèque `web-push` côté serveur.

Les autres pistes sont écartées :
- un service tiers (OneSignal, Firebase) ajoute un compte et une dépendance externe pour deux téléphones ;
- les notifications locales actuelles ne marchent que l'app ouverte.

### Le comportement

- **Activation** : un encart « Activer les notifications » apparaît sur l'accueil quand le navigateur les permet et que l'autorisation n'a pas encore été demandée. On peut le masquer. iOS exige que la demande parte d'un tap.
- **Envoi** : le serveur envoie la notification à **tous les appareils membres sauf l'auteur**. Il réagit à trois écritures :
  - `PUT messages/*` ;
  - `PUT lists/<id>`, quand c'est une création ;
  - `PATCH lists/<id>`, quand le statut passe à `validee` ou `faite`.
  - Le prénom vient de la table `devices`.
- **Tap sur la notification** : il ouvre l'app sur la liste (`#l-<id>`), ou sur l'accueil pour un message.
- **Abonnement périmé** : si le service de push répond 404 ou 410, l'abonnement est supprimé.

### Ce que ça touche

- **Serveur** :
  - une table `push_subs` (endpoint, uid, clés, date) ;
  - `GET /api/push/key` (clé publique), `POST /api/push` (s'abonner, membres seulement) et `DELETE /api/push` ;
  - un envoi injecté dans `createApp({ sendPush })` pour les tests ;
  - la nouvelle dépendance `web-push`.
- **Configuration** : trois variables d'environnement sur Render, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` et `VAPID_SUBJECT`.
  - `VAPID_SUBJECT` vaut l'URL du site.
  - Sans clés, le push est désactivé et l'app fonctionne comme avant.
  - Un script `npm run vapid` génère les clés.
- **Client** :
  - `public/sw.js` (réception et tap) ;
  - `src/push.js` (abonnement) ;
  - `src/PushHint.jsx` (l'encart) ;
  - `remote.js` (trois appels).
- **Tests** : abonnement, refus hors membre, les quatre événements déclencheurs, l'auteur exclu, nettoyage sur 410.
- **Documentation** : le README (activer les notifications, générer les clés, configurer Render).
