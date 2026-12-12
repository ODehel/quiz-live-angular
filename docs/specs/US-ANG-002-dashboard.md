# US-ANG-002 — Tableau de bord

> **Jalon « Parties »** : le sort de CA-1 et CA-13 à CA-16 (nécessaires, réécrits ou repoussés) est dans [`JALON-parties.md`](JALON-parties.md). Aucun CA de cette US n'est retiré ni renuméroté ; les réécritures sont des décisions (#182 à #190).

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** voir en un coup d'œil l'état du système dès l'ouverture de l'application,
> **afin de** savoir immédiatement si une partie est en cours, combien de buzzers sont connectés, et accéder rapidement à n'importe quelle section.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `DashboardComponent` ≥ 70 %. Couverture `GameService` ≥ 80 %.

### Chargement initial des données

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | **Implémenté le 2026-12-05** (`feat(dashboard): show the latest games`, décision #201 ; non vu dans un navigateur) : `features/dashboard/latest-games.ts`, `GameService.getAll(1, 4)`. **Rouvert par le jalon Parties** (`GET /api/v1/games` est livré, [`JALON-parties.md`](JALON-parties.md) § 3). Au chargement du composant, `GET /api/v1/games?page=1&limit=4` est appelé pour charger les 4 dernières parties | Tri serveur par date décroissante — les 4 premières entrées de la réponse sont affichées. En attendant : aucun appel à `games` (CA-13, décision #68) |
| CA-2 | ⛔ **Bloqué : route `GET /api/v1/quizzes` absente du hub (US-008), à rouvrir quand elle existe.** `GET /api/v1/quizzes` et `GET /api/v1/questions?limit=1` sont appelés en parallèle pour obtenir les compteurs | Appel simultané via `forkJoin` — aucun appel n'attend l'autre. Le `forkJoin` est suspendu et revient à la réouverture. **Part non bloquée, en attendant (décision #69) :** au chargement, seul `GET /api/v1/questions?limit=1` est appelé, seul son `total` est affiché (métrique « Questions », CA-3) ; aucun appel à `quizzes` |
| CA-3 | Les 4 métriques affichées sont : buzzers connectés, nombre de quiz, nombre de questions, nombre de parties jouées | Buzzers : depuis `GameStateService.connectedBuzzers()` (signal, temps réel ; liste de chaînes : les usernames, US-ANG-001 CA-30) — questions : depuis le `total` de la réponse de `GET /api/v1/questions?limit=1` (CA-2). ⛔ **Bloqué : route `GET /api/v1/quizzes` absente du hub (US-008), à rouvrir quand elle existe.** Quiz : depuis la réponse REST de `quizzes`. En attendant (décision #67) : la métrique « Quiz » affiche `—`, sans appel (un `0` serait faux, précédent des CA-27 et CA-31). ⛔ **Bloqué : route `GET /api/v1/games` absente du hub (US-010), à rouvrir quand elle existe.** Parties jouées : depuis la réponse REST de `games`. En attendant (décision #67) : la métrique « Parties jouées » affiche `—`, sans appel, pour la même raison |
| CA-4 | Pendant le chargement, un état de chargement est affiché à la place des métriques et de la liste | Indicateur visuel — pas de skeleton élaboré (KISS). S'applique à l'appel `GET /api/v1/questions?limit=1` : pendant cet appel, l'indicateur remplace la métrique « Questions » (décision #69). Les métriques « Quiz » et « Parties jouées » n'attendent aucun appel : elles affichent `—` dès l'ouverture (CA-3). ⛔ **Bloqué : route `GET /api/v1/games` absente du hub (US-010), à rouvrir quand elle existe.** Part « et de la liste » : l'état de chargement de la liste revient avec l'appel à `games` ; en attendant, la liste est vide sans indicateur (CA-13). **Part « liste » implémentée le 2026-12-05 (#201)** : indicateur tant que les appels `games` et `quizzes` n'ont pas tous deux répondu |
| CA-5 | En cas d'erreur sur un appel REST, les métriques concernées affichent `—` sans bloquer le reste de l'affichage | Chaque appel gère son erreur indépendamment. S'applique à l'appel `GET /api/v1/questions?limit=1` : sur erreur, « Questions » affiche `—` (décision #69). ⛔ **Bloqué : route `GET /api/v1/quizzes` absente du hub (US-008), à rouvrir quand elle existe.** Part « erreur sur l'appel à `quizzes` » : aucun appel, donc aucune erreur ; le `—` de « Quiz » est celui du CA-3. ⛔ **Bloqué : route `GET /api/v1/games` absente du hub (US-010), à rouvrir quand elle existe.** Part « erreur sur l'appel à `games` » : même chose pour « Parties jouées » et la liste (CA-13). **Part « liste » implémentée le 2026-12-05 (#201)** : sur erreur de `games`, la liste affiche `—` sans bloquer le reste ; sur erreur de `quizzes`, les parties s'affichent avec le `quiz_id` ; « Parties jouées » reste `—` sans appel |

### Bannière de partie active

| # | Critère | Résultat attendu |
|---|---|---|
| CA-6 | Si `GameStateService.isPiloting()` est `true`, la bannière bleue de partie active est affichée avec le nom du quiz, le statut et la progression (`Question N / total`) | `GameStateService.state()` fournit seulement `gameId`, `status`, `questionIndex` et `quizId` : ni le nom du quiz ni le total. **Nom (décision #91) :** champ `name` de la réponse de `GET /api/v1/quizzes/:id` (US-008 CA-24 du hub), appelé avec le `quizId` de `state()`. **Total (décision #92) :** nombre d'éléments du tableau `question_ids` de la même réponse (un seul appel donne le nom et le total) ; le total vient du quiz, pas de la partie ; `question_index` vient de `state()`. **Statut (décision #95) :** le libellé français du tableau de mapping de `StatusBadgeComponent` (`PENDING` → « En attente » ; `OPEN` et `QUESTION_*` → « En cours »), jamais la valeur brute du `GameStatus`, jamais un libellé fixe « Partie en cours ». **Progression (décision #96) :** la forme `Question N / total` quand le total est connu ; tant que le total est inconnu, `—` seul pour toute la progression, l'index n'est pas affiché sans le total. **Base de `question_index` (décision #260) :** le hub numérote à partir de 0 (`GAM_CURRENT_QUESTION_INDEX` vaut 0 par défaut ; hub, US-011 décision #131) ; la bannière affiche `Question N / total` avec N = `question_index + 1` (même texte et même conversion que le pilotage, décision #157). **Avant la première question :** en `PENDING`, la progression est `—` seul ; dès `OPEN`, elle affiche `Question N / total` (en `OPEN`, N est la prochaine question à lancer : « Question 1 » avant la première, le hub ne distinguant pas « avant la première » d'« entre deux questions »). **Nom du quiz : implémenté (décision #259)** : lu par `QuizService.getById()` au `quizId` de `state()`, seulement quand la bannière est affichée, sans relecture tant que le `quizId` ne change pas. **Progression : implémentée (décision #261)** : le total est `question_ids.length` de la même lecture que le nom (un seul appel), `Question N / total` en `OPEN` et `QUESTION_*` (en `OPEN` sans indice reçu : N = 1), `—` seul en `PENDING` et tant que le total est inconnu ; à un changement de `quizId`, ni l'ancien nom ni l'ancien total ne restent affichés. **Tant que le nom ou le total ne sont pas connus (chargement en cours, échec de l'appel, pas de `quizId` ; décisions #93 et #96) :** la bannière reste visible, avec le statut (décision #95), et affiche `—` à la place du nom (sans toast ni message) et `—` seul pour toute la progression (précédent du CA-5) ; elle n'est jamais masquée pour cette raison (seuls CA-7, CA-28 et CA-31 la masquent). `isPiloting()` est vrai pour `PENDING`, `OPEN` et `QUESTION_*`, faux pour `null`, `COMPLETED` et `IN_ERROR` : la bannière est absente pour ces trois derniers (décisions #86 à #88). Exception : en état « Déconnecté », la bannière est absente quel que soit `isPiloting()` (CA-28) |
| CA-7 | Si `GameStateService.isPiloting()` est `false`, la bannière est absente | Aucun élément résiduel dans le DOM |
| CA-8 | Le bouton "Reprendre le pilotage" de la bannière navigue vers `/pilot/lobby` si `status === 'PENDING'`, vers `/pilot/play` si `status` est `OPEN` ou un état `QUESTION_*` | Routage conditionnel sur le signal `GameStateService.status()`. **Implémenté (décision #262, qui lève #94)** : le bouton (`app-button`, icône `play`, `data-testid="resume-piloting-button"`) est dans la bannière et vit et meurt avec elle (absent en `COMPLETED`, `IN_ERROR`, « Déconnecté » et avant le premier sync, CA-28 et CA-31 : aucun élément résiduel dans le DOM). La règle de destination est lue d'un seul endroit, `activeGameRoute()` (`core/game-state/active-game-route.ts`), par le bouton et par `noActiveGameGuard` (CA-22, décision #89). Non vu dans un navigateur |
| CA-9 | La bannière se met à jour en temps réel si une partie est créée ou démarrée depuis un autre onglet | `GameStateService` est mis à jour par `dispatch()` d'un `game_state_sync` complet (US-ANG-001 CA-20 : sync du hub après `auth_success` ou réponse à `request_game_state`) — le composant réagit via `computed`. Un `game_state_sync` sans champs de partie ne touche pas la bannière (US-ANG-001 CA-31) |

### Compteur de buzzers en temps réel

| # | Critère | Résultat attendu |
|---|---|---|
| CA-10 | La métrique "Buzzers connectés" reflète `GameStateService.connectedBuzzers().length` | Mise à jour instantanée sur tout changement du signal — aucun polling : liste initiale par `request_game_state`, puis `buzzer_connected` / `buzzer_disconnected` (US-ANG-001 CA-27 à CA-29). Exceptions : en état « Déconnecté », la métrique affiche `—` (CA-27) ; tant que la liste n'a jamais été reçue, elle affiche `—` aussi (CA-31) |
| CA-11 | Le sous-titre de la métrique liste les usernames des buzzers connectés, séparés par une virgule, tronqués à 3 noms si plus de 3 | Au-delà : `alice, bob, charlie +2` |
| CA-12 | La liste des buzzers connectés dans la carte dédiée se met à jour en temps réel | Même source : `GameStateService.connectedBuzzers()` (usernames, US-ANG-001 CA-30). Pendant une coupure de la socket, la dernière liste reste affichée et « Reconnexion… » (CA-24) signale qu'elle peut être périmée (US-ANG-001 CA-33). En état « Déconnecté », la carte est vide (CA-27), comme tant que la liste n'a jamais été reçue (CA-31) |

### Liste des dernières parties

| # | Critère | Résultat attendu |
|---|---|---|
| CA-13 | **Implémenté le 2026-12-05** (#201 ; `LatestGames`, `StatusBadge` ; widget sans partie : liste vide sans message ; non vu dans un navigateur). **Rouvert par le jalon Parties** (`GET /api/v1/games` est livré, [`JALON-parties.md`](JALON-parties.md) § 3). La liste affiche les 4 dernières parties avec nom de la partie (quiz name), statut, date formatée | Statut rendu par `StatusBadgeComponent` avec couleur appropriée par statut. En attendant (décision #68) : le widget « Dernières parties » reste visible, sa liste est vide sans aucun message (pas de texte du type « aucune partie ») et `games` n'est pas appelé ; cohérent avec la carte vide du CA-31 |
| CA-14 | **Rouvert par le jalon Parties** (`GET /api/v1/games` est livré, [`JALON-parties.md`](JALON-parties.md) § 3). **Repoussé** : pas de « Voir » pour une partie terminée (#185, US-013). Un clic sur "Voir" redirige vers `/games/:id/results` si la partie est `COMPLETED` | Navigation Angular Router |
| CA-15 | **Rouvert par le jalon Parties** (`GET /api/v1/games` est livré, [`JALON-parties.md`](JALON-parties.md) § 3). **Repoussé** : pas de reprise de `OPEN` ni `QUESTION_*` (#182, US-019). Un clic sur "Voir" redirige vers `/pilot/play` si la partie est `OPEN` ou un état `QUESTION_*` | Navigation Angular Router |
| CA-16 | **Implémenté le 2026-12-05** (#201 ; relecture `getById`, statut lu différent de `PENDING` ou échec : toast « La partie n'a pas pu être ouverte », rien d'hydraté ; même règle que US-ANG-006 CA-5). **Rouvert par le jalon Parties** (`GET /api/v1/games` est livré, [`JALON-parties.md`](JALON-parties.md) § 3). Un clic sur "Voir" redirige vers `/pilot/lobby` si la partie est `PENDING` | Navigation Angular Router |

### Bouton "Nouvelle partie"

| # | Critère | Résultat attendu |
|---|---|---|
| CA-17 | Le bouton "Nouvelle partie" est visible en permanence dans l'en-tête de la page | Toujours présent |
| CA-18 | Si `GameStateService.isPiloting()` est `true`, un clic sur "Nouvelle partie" affiche un toast d'avertissement "Une partie est déjà en cours" et ne navigue pas | Aucune navigation — le toast disparaît après 4 secondes. `isPiloting()` : voir CA-6 (faux en `COMPLETED` et `IN_ERROR` : le toast n'est pas affiché et le clic navigue, décisions #87 et #88). Exception : en état « Déconnecté », `isPiloting()` est ignoré (CA-29) |
| CA-19 | Si `GameStateService.isPiloting()` est `false`, un clic navigue vers `/games/new` | Navigation Angular Router |

### Navigation latérale

| # | Critère | Résultat attendu |
|---|---|---|
| CA-20 | La sidebar affiche les liens vers Tableau de bord, Thèmes, Questions, Quiz, Jingles, Toutes les parties | Lien actif mis en évidence selon la route courante. **Emplacement (décision #104) :** la sidebar est rendue par `Shell` (`core/layout/shell.ts`), donc sur toutes les pages sous `authGuard` qu'il porte, y compris `/pilot/*` : même règle que la topbar (CA-35). **Préfixe (décision #101) :** les pages du groupe Contenu vivent sous `/content/*` (parent `content` porteur de `noActiveGameGuard`, CA-22). **Cibles (décision #102) :** Tableau de bord `/dashboard` ; Thèmes `/content/themes` ; Questions `/content/questions` ; Quiz `/content/quizzes` ; Jingles `/content/sounds` (libellé affiché « Jingles ») ; Toutes les parties `/games`. **Lien dont la route est absente (décision #103) :** le lien est absent du DOM, sans aucun élément résiduel (précédent du CA-8, décision #94). État au 2026-11-25 (vérifié, `a6d2083` : `app.routes.ts` ne porte que `dashboard` et `themes`, enfants de `Shell`, qui ne rend que la topbar ; la session `fix(themes): serve the themes list under /content/themes` a ensuite migré `themes` vers `content/themes`, la route existe, le lien « Thèmes » n'est plus bloqué par sa route) : ⛔ **Bloqué : route `/content/quizzes` absente de `app.routes.ts`, à rouvrir quand elle existe** (lien « Quiz »). ~~Bloqué : route `/content/sounds` absente~~ **Levé le 2026-12-09** (`feat(sounds): list the jingles`, décision #227) : la route `/content/sounds` existe (`SoundList`, US-ANG-005 CA-1 à CA-3, enfant du parent `content`), le lien « Jingles » (`nav-sounds`) est affiché après « Quiz » et avant « Toutes les parties », vers `/content/sounds`, et suit les mêmes règles que « Thèmes », « Questions » et « Quiz » (CA-21, CA-22 par `noActiveGameGuard` sur le parent `content`, CA-29) ; la sidebar porte ses six liens ; non vu dans un navigateur. **Levé le 2026-12-03** (`feat(games): list the games with their quiz, status and date`, décision #193) : la route `/games` existe (`GameList`, sans garde, #186), le lien « Toutes les parties » (`nav-games`) est affiché après « Questions », vers `/games`, mis en évidence seulement sur `/games` exactement, jamais verrouillé ; non vu dans un navigateur. **Implémenté le 2026-11-26** (`feat(layout): show the sidebar with links to the available pages`, base `a13ffc0`, décisions #106 à #108) : `core/layout/sidebar.ts` (`app-sidebar`), rendu par `Shell` ; seuls « Tableau de bord » (`/dashboard`) et « Thèmes » (`/content/themes`) sont affichés, le lien actif porte la classe `active` et `aria-current="page"` ; les quatre autres liens restent bloqués (ci-dessus) et absents du DOM. La liste des liens est écrite dans le gabarit : poser une route de #102 n'ajoute pas son lien (`DEBTS.md`). Non vu dans un navigateur. **Lien actif, même verrouillé (décision #116) :** la mise en évidence suit la route courante que le lien soit actif ou désactivé (CA-21) : pendant une partie, « Thèmes » reste mis en évidence quand la route courante est `/content/themes`. **Implémenté le 2026-11-26** (`fix(layout): keep the Themes link highlighted while a game is in progress`, base `67eb92b`, décision #119) : `core/layout/sidebar.ts` dérive l'état actif de « Thèmes » de l'URL courante (`isActive`), lié à `active` et `aria-current="page"` dans `sidebar.html` ; verrouillé, le lien reste mis en évidence sur `/content/themes` et ne l'est pas ailleurs ; « Tableau de bord » inchangé (`routerLinkActive`). Non vu dans un navigateur ni au lecteur d'écran (`DEBTS.md`). **Lien « Questions » implémenté le 2026-11-26** (`feat(questions): list the questions with their total`, décisions #120 à #123) : la route `/content/questions` existe (page `QuestionList`, US-ANG-003), le lien « Questions » est affiché après « Thèmes » (`nav-questions`), vers `/content/questions`, et suit les mêmes règles que « Thèmes » (mis en évidence sur sa route, y compris désactivé, CA-21 et CA-29) ; `core/layout/sidebar.ts` rend les liens de contenu par une boucle sur `contentLinks`, dont l'état actif vient de `isActive` (#122), « Tableau de bord » garde `routerLinkActive`. Non vu dans un navigateur |
| CA-21 | Les liens du groupe Contenu (Thèmes, Questions, Quiz, Jingles) sont visuellement désactivés et non cliquables si `GameStateService.isPiloting()` est `true` | Style `opacity: 0.4; pointer-events: none` — un tooltip explique "Indisponible pendant une partie". `isPiloting()` : voir CA-6 (faux en `COMPLETED` et `IN_ERROR` : les liens restent actifs, décisions #87 et #88). Exception : en état « Déconnecté », `isPiloting()` est ignoré (CA-29). Un lien absent du DOM (CA-20, décision #103) n'est pas affiché : il n'y a rien à désactiver pour lui, ni style ni tooltip **Implémenté le 2026-11-26** (`feat(layout): disable the content links of the sidebar while a game is in progress`, base `e4e1925`, décisions #109 à #111) : `core/layout/sidebar.ts` lit `GameStateService.isPiloting()` ; seul « Thèmes » est du groupe Contenu dans le DOM (« Tableau de bord » est hors groupe, toujours actif ; Questions, Quiz et Jingles sont absents, rien à désactiver). Pendant une partie : classe `locked` (`opacity: 0.4; pointer-events: none`), plus de `routerLink` ni de `href` (inactivable au clavier, #109), `aria-disabled="true"`, info-bulle « Indisponible pendant une partie » portée par l'élément englobant (#110). Non vu dans un navigateur. **Page de contenu déjà ouverte (décision #115) :** si la partie démarre alors que l'utilisateur est déjà sur une page `/content/*` (cas de référence : `/content/themes`, partie démarrée depuis un autre onglet, CA-9), la page reste inchangée et utilisable : ni redirection, ni toast ; seule la sidebar se verrouille. Le CA-22 ne vaut que pour une navigation, pas pour une page déjà ouverte ; rien de ce que l'utilisateur est en train de saisir n'est perdu. **Lien actif et grisé (décision #116) :** si la route courante est `/content/themes` (ou `/content/questions` pour « Questions », décision #122), le lien « Thèmes » désactivé reste mis en évidence : il porte `active` et `aria-current="page"` en plus de `locked` (CA-20 : « mis en évidence selon la route courante » reste vrai verrouillé). L'état actif se dérive de l'URL courante, pas de la présence d'un `routerLink` (le lien désactivé n'en a plus, #109). **Décidé le 2026-11-26 (décision #115) :** la page déjà ouverte reste inchangée (le guard ne s'évalue qu'à la navigation) ; verrouillé le 2026-11-26 par `keeps the open content page when a game starts, until the user navigates` (`app.routes.spec.ts`, `feat(questions): list the questions with their total`, décision #123). **Lien actif et grisé : implémenté le 2026-11-26** (`fix(layout): keep the Themes link highlighted while a game is in progress`, décision #119) : `sidebar.spec.ts`, bloc `highlights the link of the current route while a game is in progress` ; non vu dans un navigateur. **Lien « Questions » (décision #122, `feat(questions): list the questions with their total`, 2026-11-26) :** le lien « Questions » (`nav-questions`) est du groupe Contenu et suit les mêmes règles que « Thèmes » : désactivé pendant une partie avec la même info-bulle, actif en « Déconnecté », encore mis en évidence sur `/content/questions` quand il est désactivé (`sidebar.spec.ts`, bloc `the "Questions" link`) ; non vu dans un navigateur |
| CA-22 | Si une tentative de navigation directe vers une route `/content/*` est effectuée alors que `GameStateService.isPiloting()` est `true`, `noActiveGameGuard` redirige vers `/pilot/lobby` si `status()` vaut `PENDING`, sinon vers `/pilot/play` | Le guard est évalué par le Router, pas par la sidebar. Même règle de destination que le bouton de la bannière (CA-8, décision #89). `isPiloting()` : voir CA-6 (faux en `COMPLETED` et `IN_ERROR` : pas de redirection). Exception : en état « Déconnecté », aucune partie n'est connue (CA-29) **Implémenté le 2026-11-26** (`feat(guards): redirect the content pages to the game in progress`, base `9fd57c6`, décisions #112 à #114) : `core/game-state/no-active-game.guard.ts`, posé en `canActivate` sur le parent `content` de `app.routes.ts` (`authGuard` reste sur `Shell`) ; il rend un `UrlTree` vers `/pilot/lobby` (`PENDING`) ou `/pilot/play` (`OPEN`, `QUESTION_*`), et laisse passer en `null`, `COMPLETED` et `IN_ERROR`. Les routes `/pilot/lobby` et `/pilot/play` n'existent pas encore : la redirection échouerait en navigation, état inatteignable en réel (le hub n'a pas de route `games`) ; prouvée sur l'`UrlTree` et par des tests de route, non vue dans un navigateur. **Précisions décidées le 2026-11-26 :** (1) **page déjà ouverte (décision #115) :** le CA-22 vaut « à la navigation » et pas pour une page déjà ouverte : une partie qui démarre pendant que l'utilisateur est sur `/content/*` ne redirige pas, ne notifie pas (voir CA-21) ; (2) **content vers content (décision #117) :** le guard vaut aussi pour une navigation d'une page de contenu à une autre pendant une partie (par exemple de `/content/themes` à `/content/questions`), pas seulement pour l'entrée dans `content` ; même destination (CA-8, décision #89), mêmes exceptions (`COMPLETED`, `IN_ERROR`, `null`, « Déconnecté ») ; le modèle de mise en œuvre est un choix d'implémentation non observable (décision #118). **Implémenté le 2026-11-26** (`feat(questions): list the questions with their total`, décisions #117, #118 et #123) : `app.routes.ts` pose `canActivateChild: [noActiveGameGuard]` sur `content` ; le guard se rejoue d'une page de contenu à une autre (`/content/themes` vers `/content/questions` et inversement), même destination, mêmes exceptions ; `app.routes.spec.ts`, bloc `the content pages while a game is in progress` (tests `sends the navigation from … to … to the game in progress, once the game has started`). La redirection mène toujours à des routes `/pilot/*` absentes, non vue dans un navigateur (#114) |

### Statut de connexion serveur

| # | Critère | Résultat attendu |
|---|---|---|
| CA-23 | La topbar affiche l'adresse du serveur et un indicateur vert "Connecté" quand la session est authentifiée : la socket est ouverte et `auth_success` a été reçu | État lu depuis `WebSocketService.isConnected()` (signal), vrai à `auth_success`, faux dès que la socket se ferme. Une socket ouverte dont `auth_success` n'est pas encore reçu n'est pas « Connecté » (CA-24). Le renouvellement de token d'une session déjà authentifiée ne change pas le vert (CA-34). **Adresse du serveur :** `hôte:port` tiré de `environment.wsUrl`, sans schéma ni chemin (`ws://localhost:3000/ws` → `localhost:3000`), à côté de l'indicateur ; port implicite (`ws://h:80`, `wss://h:443` ou aucun port, `URL.port` vide) : hôte seul (`ws://h/ws` → `h`) ; aucun nouveau champ d'environnement (décisions #76 et #80). Si `wsUrl` n'est pas une URL exploitable (aucun `hôte:port` à extraire), la topbar affiche la valeur brute de `wsUrl`, telle quelle : la règle `hôte:port` ne vaut que pour une URL valide (décision #79). L'adresse est la même dans les trois états (CA-24, CA-26, décision #77) |
| CA-24 | L'indicateur est l'orange "Reconnexion…" dès que l'ouverture de la socket est appelée et tant que `auth_success` n'est pas reçu, quelle qu'en soit la raison : premier démarrage, démarrage avec hub éteint (boucle de reprise, US-ANG-001 CA-9), reprise après coupure. Il l'est aussi pendant l'attente du backoff entre deux tentatives, la reprise étant alors en cours | État lu depuis `WebSocketService.isReconnecting()` (signal) : vrai de l'appel d'ouverture de la socket jusqu'à `auth_success`, d'une tentative à la suivante (reprise indéfinie, US-ANG-001 CA-9) ; jamais vrai en même temps que `isConnected()`. Trois états et pas de quatrième : vert = authentifié (CA-23), rouge « Déconnecté » = cause permanente (CA-26), orange = tout le reste. Au tout premier démarrage, le libellé « Reconnexion… » est un peu imprécis (rien n'a été perdu) : assumé (décision #61). La topbar affiche aussi l'adresse du serveur à côté de l'orange, comme au vert (CA-23) et au rouge (CA-26) : même règle `hôte:port`, port implicite et valeur brute inclus (décision #77) |
| CA-25 | `GET /api/v1/health` est appelé par `Shell`/`TopBar` (et non par le `Dashboard`) : à la création du shell, donc une fois par chargement de l'application, plus une fois après un retour depuis `/error` (qui recrée le shell) ; puis rappelé à chaque retour à « Connecté » après une coupure (front montant de `WebSocketService.isConnected()` ; ni le premier passage à « Connecté », déjà couvert par l'appel de la création, ni le renouvellement de token `auth_refresh`, qui ne change pas `isConnected()`, CA-34). Le header `Authorization` peut accompagner l'appel (voir « Appel à `GET /api/v1/health` ») | La version du serveur est affichée dans la pastille de la topbar, **après l'adresse du serveur**, séparée par « · » : `· v1.0.0` (préfixe « v » collé à la valeur du champ `version` de la réponse, US-020 CA-4). Même emplacement que l'adresse : sur toutes les pages protégées par `authGuard`, `/pilot/*` comprises, jamais sur `/error` (CA-35) ; aucun `title`, aucune infobulle (CA-30, décision #83). **Indisponible (décision #180) :** tant que la réponse n'est pas arrivée, sur échec (réseau coupé, hub éteint, `404`, `4xx`, `5xx`, corps non JSON) et quand la valeur reçue n'est pas une chaîne non vide ou vaut `"unknown"` (repli du hub, US-020), **rien n'est affiché** : aucun élément dans le DOM, ni `—`, ni toast, ni navigation vers `/error`. Après un rappel en échec ou indisponible, la dernière version connue reste affichée. **Indépendante de l'indicateur :** la version est visible dans les trois états (Connecté, Reconnexion…, Déconnecté) et n'est jamais effacée hors rechargement (précédents CA-27, CA-31, CA-12 et décision #77). Seule `version` est lue (`status`, `uptime_seconds` et `timestamp` sont ignorés). Aucun délai maximal sur l'appel, aucun repli vers `/health` (route qui n'existe plus côté hub). **Implémenté le 2026-12-03** (`feat(dashboard): show the hub version on the dashboard`, décision #181) : `core/health/health.service.ts` (`HealthService`, racine, `hubVersion()` en lecture seule, `refresh()`) ; `TopBar` l'appelle à sa création et à chaque retour à « Connecté » après une coupure qu'elle a vue ; `top-bar.html` rend `· v{version}` après l'adresse, sans `title`. Prouvé par `health.service.spec.ts`, `top-bar.spec.ts`, `app.routes.spec.ts` et `app.config.whole-game.spec.ts` ; non vu dans un navigateur (`DEBTS.md`) |
| CA-26 | Quand aucune socket n'est ouverte et qu'aucune reprise n'est en cours, c'est-à-dire quand l'ouverture de la socket a levé une exception (US-ANG-001 CA-35), au démarrage comme dans la reprise du CA-9, la topbar affiche l'adresse du serveur et un indicateur rouge « Déconnecté » | Troisième état, distinct du vert « Connecté » (CA-23) et de l'orange « Reconnexion… » (CA-24), qui ne changent pas. État lu depuis `WebSocketService.isDisconnected()` (signal), vrai à partir de l'exception et jusqu'au rechargement de l'application : aucune reprise ne le fait retomber. L'adresse suit la règle du CA-23. Ce rouge naît d'une exception de `new WebSocket(wsUrl)`, dont la cause typique est une `wsUrl` invalide : la topbar affiche alors la valeur brute de `wsUrl`, telle quelle (CA-23, décision #79) |
| CA-27 | En état « Déconnecté », la métrique « Buzzers connectés » affiche `—` (précédent du CA-5), la carte de la liste des buzzers (CA-12) est vide et le sous-titre de la métrique (CA-11) ne liste aucun nom | Vaut dans tous les cas « Déconnecté », y compris après une reprise du CA-9 qui a levé l'exception : aucune dernière liste n'est conservée à l'affichage. Le dashboard n'affiche pas `GameStateService.connectedBuzzers()` dans cet état ; la donnée tenue par le service n'est pas modifiée (US-ANG-001 CA-33 reste valable pour la simple coupure avec reprise en cours, CA-12). Les métriques et la liste issues du REST (CA-1 à CA-5, CA-13 ; certaines sont bloquées ou réduites à un `—` tant que des routes manquent, voir leur marquage) ne dépendent pas de l'état de la socket |
| CA-28 | En état « Déconnecté », la bannière de partie active est absente | Dérogation au CA-6 : la bannière est absente même si `GameStateService.isPiloting()` est `true`, le dashboard ignorant un état périmé. Aucun élément résiduel dans le DOM (CA-7) |
| CA-29 | En état « Déconnecté », le dashboard lit CA-18, CA-21 et CA-22 comme si aucune partie n'était connue, quelle que soit la valeur de `GameStateService.isPiloting()` ou de `state()` | Dérogation au CA-18 : « Nouvelle partie » reste visible (CA-17), n'affiche pas le toast « Une partie est déjà en cours » et navigue vers `/games/new` (CA-19). Dérogation au CA-21 : les liens du groupe Contenu restent actifs ; un lien absent (CA-20, décision #103) n'est pas affiché, donc rien à activer ni à désactiver pour lui. **Part sidebar implémentée le 2026-11-26** (décision #111) : `Sidebar` calcule `isPiloting() && !isDisconnected()`, « Thèmes » reste actif en « Déconnecté » quelle que soit la valeur de `isPiloting()`. **Part guard implémentée le 2026-11-26** (décision #112) : `noActiveGameGuard` lit `WebSocketService.isDisconnected()` et laisse passer avant toute lecture du statut. `noActiveGameGuard` (CA-22) est lu de même : aucune redirection (ni vers `/pilot/lobby` ni vers `/pilot/play`). Un éventuel conflit avec une partie réellement active est arbitré par le hub (réponse 409 `ACTIVE_GAME_EXISTS`, US-010 CA-7 du hub) |
| CA-30 | L'indicateur « Déconnecté » est un libellé seul | Sans action, sans infobulle et sans bouton « Réessayer » : cohérent avec US-ANG-001 CA-35, la cause étant permanente et aucune reprise n'étant tentée |
| CA-31 | Au premier démarrage, tant qu'aucun `game_state_sync` portant `connected_buzzers` n'a été accepté (CA-32), la liste des buzzers est inconnue : la métrique « Buzzers connectés » affiche `—`, la carte de la liste (CA-12) est vide, le sous-titre de la métrique (CA-11) ne liste aucun nom et la bannière est absente | Aligné sur CA-27 et CA-28 : un `0` serait faux tant que la liste est inconnue (précédent du CA-5). Vaut quelle que soit la couleur de l'indicateur, orange (CA-24) ou vert entre `auth_success` et le premier sync. Vaut seulement avant la première liste connue : ensuite CA-12 (dernière liste conservée pendant une coupure) s'applique. Les métriques et la liste issues du REST ne dépendent pas de cet état (CA-5, CA-27) : y compris le `—` des métriques « Quiz » et « Parties jouées » (CA-3) et la liste vide (CA-13) tant que leurs routes sont absentes |
| CA-32 | Ce qui lève l'état du CA-31 : tout `game_state_sync` accepté qui porte `connected_buzzers`, complet ou partiel au sens d'US-ANG-001 CA-31, même si la liste est vide | Liste vide : la métrique affiche alors `0`, correct car la liste est connue. Ne le lèvent pas : un sync sans `connected_buzzers`, un sync rejeté (US-ANG-001 CA-20, décisions #41 à #43, qui ne change rien) ni un `buzzer_connected` ou `buzzer_disconnected` seul. La bannière, elle, dépend toujours d'un sync complet (CA-6, CA-9). Une fois la liste connue, l'état du CA-31 ne retombe jamais (CA-12 s'applique), sauf « Déconnecté » (CA-27), qui prime |
| CA-33 | Si `auth_success` n'arrive jamais (hub éteint avec reprise indéfinie, ou hub qui accepte la socket sans répondre), l'indicateur reste orange « Reconnexion… » sans limite de durée, et le `—` et la carte vide du CA-31 restent | Cohérent avec US-ANG-001 CA-9 (reprise indéfinie). Aucun délai maximal n'est spécifié : ni passage au rouge, ni page d'erreur. Le hub muet après l'ouverture de la socket n'a pas de garde-fou : dette (`DEBTS.md`), décision #63 |
| CA-34 | Pendant le renouvellement de token d'une session authentifiée (`auth_refresh` envoyé, `auth_success` à venir, US-ANG-001 CA-13, CA-14 et CA-32), l'indicateur reste vert « Connecté » | La socket est ouverte et déjà authentifiée : `isReconnecting()` ne dépend que des ouvertures de socket, jamais de `auth_refresh`, et `isConnected()` reste vrai. Un échec du refresh qui ferme la socket (US-ANG-001 CA-15) passe par la reprise, donc par l'orange (CA-24) |
| CA-35 | La topbar est affichée sur les pages protégées par `authGuard` : aujourd'hui `/dashboard` et `/content/themes`, puis les futures pages de contenu. Elle n'est jamais affichée sur `/error` ni sur `/playground` | Valable pour l'indicateur (CA-23, CA-24, CA-26, CA-30) et l'adresse du serveur, dans les trois états (CA-23, décision #77), et pour la version du serveur (CA-25, décision #180). La règle suit la protection de la route par `authGuard`, pas une liste de pages : une future page protégée porte la topbar sans nouveau critère. Un `4004` mène à `/error` : aucune topbar, donc aucun état de l'indicateur (« Points de vigilance », décision #74). Décision #78. Le découpage (shell, composant partagé) n'est pas observable : il est laissé à la mise en œuvre (`DEBTS.md`) |

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code.

### `DashboardComponent` — interface et chargement

```typescript
@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatusBadgeComponent, PaginatorComponent, /* ... */]
})
export class DashboardComponent {
  private readonly questionService = inject(QuestionService);
  protected readonly gs         = inject(GameStateService);
  private readonly router       = inject(Router);

  // Métriques REST
  protected readonly questionCount = signal<number | null>(null);
  protected readonly isLoading     = signal(true);
  // ⛔ Bloqués (route absente du hub, à rouvrir quand elle existe) :
  //   recentGames (GET /api/v1/games, US-010, CA-1 et CA-13 à CA-16) et quizCount
  //   (GET /api/v1/quizzes, US-008, CA-2). En attendant : « Quiz » et « Parties jouées »
  //   affichent `—` sans appel (CA-3), la liste du widget est vide sans message (CA-13).
  //   Pas d'inject(GameService) ni d'inject(QuizService) dans le dashboard tant que bloqué.
  // Bannière (CA-6, décisions #91 à #93 et #259) : le nom vient de GET /api/v1/quizzes/:id
  //   (`name`), résolu avec `gs.state().quizId` par `QuizService.getById()`, quand la bannière est affichée ; inconnu (chargement, échec, pas de `quizId`) : `—`.
  //   Le total (`question_ids.length`) vient du même appel : `Question N / total`, N = `questionIndex + 1` ; `—` seul en `PENDING` et tant que le total est inconnu (décisions #96, #260 et #261) ; le statut reste affiché, en libellé français (décision #95).
  // Bouton « Reprendre le pilotage » (CA-8, décision #262) : dans la bannière, `router.navigate([activeGameRoute(gs.status())])`.
  //   La règle de destination vit dans `core/game-state/active-game-route.ts`, partagée avec `noActiveGameGuard`.

  constructor() {
    this.loadDashboardData();
  }

  // Tant que quizzes est bloqué (CA-2, décision #69) : un seul appel,
  // GET /api/v1/questions?limit=1, dont on lit `total` ; erreur → `—` (CA-5).
  // Le forkJoin { games, quizCount, questionCount } revient à la réouverture,
  // chaque observable protégé par catchError(() => of(null)) (voir « Points de vigilance »).
  private loadDashboardData(): void {
    // La forme exacte de l'appel (filtres, service) est un choix d'implémentation, non observable.
    this.questionService.getAll({ limit: 1 })
      .pipe(map((page) => page.total), takeUntilDestroyed())
      .subscribe({
        next: (total) => {
          this.questionCount.set(total);
          this.isLoading.set(false);
        },
        error: () => this.isLoading.set(false) // questionCount reste null → `—`
      });
  }

  protected onNewGameClick(): void {
    if (this.gs.isPiloting()) {
      // afficher toast
      return;
    }
    this.router.navigate(['/games/new']);
  }

  // ⛔ Bloqué avec CA-14 à CA-16 (aucune partie n'est listée tant que `games` est absent)
  protected gameDetailRoute(game: Game): string {
    const s = game.status;
    if (s === 'COMPLETED' || s === 'IN_ERROR') return `/games/${game.id}/results`;
    if (s === 'PENDING') return '/pilot/lobby';
    return '/pilot/play';
  }
}
```

### `GameService` — méthodes utilisées par ce composant

> ⛔ **Bloqué : route `GET /api/v1/games` absente du hub (US-010), à rouvrir quand elle existe.** Tant qu'elle est absente, le dashboard n'appelle aucune de ces deux méthodes (CA-1, CA-3, CA-13, décisions #67 et #68). Elles sont décrites pour la réouverture ; `getCount()` est la lecture du total des parties pour « Parties jouées ».

```typescript
// Retourne les N parties les plus récentes (tri serveur, page 1)
getRecent(limit: number): Observable<Game[]>;

// Retourne uniquement le total depuis la réponse paginée (limit=1)
getCount(): Observable<number>;
```

### `WebSocketService` — signals supplémentaires requis

```typescript
// Ajoutés pour l'indicateur de connexion dans la topbar
readonly isConnected    = signal(false);
readonly isReconnecting = signal(false);
// Comportement observable (CA-23, CA-24, CA-34), sans présumer de l'endroit où il est codé :
// - isConnected : vrai à auth_success, faux dès que la socket se ferme ;
// - isReconnecting : vrai de l'appel d'ouverture de la socket (le tout premier compris)
//   jusqu'à auth_success, y compris pendant l'attente du backoff entre deux tentatives ;
//   jamais modifié par auth_refresh ;
// - jamais vrais en même temps.

// État « Déconnecté » (CA-26) : vrai quand l'ouverture de la socket a levé une exception
// (US-ANG-001 CA-35), jamais remis à faux sans rechargement de l'application
readonly isDisconnected = signal(false);
```

### Liste des buzzers « inconnue » ou « vide »

Le dashboard distingue une liste inconnue (aucun `game_state_sync` portant `connected_buzzers` n'a été accepté, CA-31) d'une liste connue et vide (`0`, CA-32). `GameStateService.connectedBuzzers()` vaut `[]` dans les deux cas : l'information « connue ou non » ne s'y lit pas. Sa forme n'est pas observable : choix d'implémentation, tranché à la session `feat(dashboard): show the connected buzzers on the dashboard` (décision #72) : signal `GameStateService.buzzersKnown`, `false` jusqu'à la première liste de chaînes acceptée, jamais remis à `false`.

### Appels REST au chargement

Le hub n'expose aujourd'hui que les routes `themes`, `questions`, `POST /api/v1/token`, `/ws` et `GET /api/v1/health` (US-020, livrée par la PR #311 du hub ; `/health` n'existe plus et répond `404`). Les routes `games` (US-010) et `quizzes` (US-008, liste et lecture par ID) y sont absentes : les appels qui les visent sont bloqués et le dashboard ne les émet pas. `GET /api/v1/health` est actif (CA-25, décision #180).

| Appel | Endpoint | Justification | État |
|---|---|---|---|
| Dernières parties | `GET /api/v1/games?page=1&limit=4` | 4 lignes dans le widget "Dernières parties" | ⛔ Bloqué : route `GET /api/v1/games` absente du hub (US-010), à rouvrir quand elle existe. Aucun appel ; widget visible, liste vide sans message (CA-13) |
| Nombre de quiz | `GET /api/v1/quizzes?page=1&limit=1` → `total` | Métrique dashboard | ⛔ Bloqué : route `GET /api/v1/quizzes` absente du hub (US-008), à rouvrir quand elle existe. Aucun appel ; « Quiz » affiche `—` (CA-3) |
| Nombre de parties jouées | `GET /api/v1/games` → `total` | Métrique dashboard | ⛔ Bloqué : route `GET /api/v1/games` absente du hub (US-010), à rouvrir quand elle existe. Aucun appel ; « Parties jouées » affiche `—` (CA-3) |
| Nom du quiz et total de la bannière | `GET /api/v1/quizzes/:id` → `name`, `question_ids.length` | Bannière de partie active (CA-6) : un seul appel pour le nom et le total, avec le `quizId` de `GameStateService.state()` | Actif (décisions #259 et #261) : un appel par `quizId` tant que la bannière est affichée ; nom et total inconnus : `—` (CA-6, décisions #91 à #93, #96 et #260) |
| Nombre de questions | `GET /api/v1/questions?limit=1` → `total` | Métrique dashboard | Actif. Appel seul tant que `quizzes` est bloqué ; le `forkJoin` du CA-2 revient à la réouverture (décision #69) |
| Health check | `GET /api/v1/health` | Version serveur, affichée dans la pastille de la topbar (CA-25) | Actif, appelé par `Shell`/`TopBar` et non par le `Dashboard` : à la création du shell, puis à chaque retour à « Connecté » après une coupure (CA-25, décision #180). Indisponible (échec, valeur non chaîne, vide ou `"unknown"`) : rien n'est affiché. Le Bearer peut partir, le hub l'ignore (voir « Appel à `GET /api/v1/health` ») |

### Format de date affiché

```typescript
// Formatage des dates dans la liste des parties
// Aujourd'hui : "Auj. HH:mm"
// Hier : "Hier HH:mm"
// Autre : "DD MMM" (ex. : "26 mars")
// Basé sur Intl.DateTimeFormat — pas de dépendance externe (YAGNI)
```

### `StatusBadgeComponent` — mapping des statuts

| Statut | Couleur | Libellé |
|---|---|---|
| `PENDING` | Ambre | En attente |
| `OPEN` | Bleu | En cours |
| `QUESTION_TITLE` / `QUESTION_OPEN` / `QUESTION_BUZZED` / `QUESTION_CLOSED` | Bleu | En cours |
| `COMPLETED` | Vert | Terminée |
| `IN_ERROR` | Rouge | Erreur |

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Chargement des 4 dernières parties et affichage (⛔ bloqué : `games` absent du hub, CA-1 et CA-13 à CA-16) | Pagination de la liste complète (→ US-ANG-006) |
| Métriques quiz, questions, parties, buzzers (⛔ « Quiz » et « Parties jouées » bloquées : `—`, CA-3) | Graphiques ou visualisations avancées (YAGNI) |
| Bannière de partie active avec lien contextuel (nom du quiz : fait, #259 ; total et progression : fait, #261 ; bouton « Reprendre le pilotage » : fait, CA-8, #262) | Détail de la question en cours sur le dashboard |
| Mise à jour temps réel des buzzers via Signals | Abonnement à d'autres messages WebSocket (→ US-ANG-008/009) |
| Indicateur de connexion WebSocket, adresse et version du serveur, sur les pages protégées par `authGuard` (CA-23 à CA-26, CA-30, CA-35 ; version : CA-25) | Health check détaillé (YAGNI) : seule `version` est lue |
| Navigation contextuelle "Nouvelle partie" | Gestion d'erreur REST avec retry automatique (YAGNI) |
| Désactivation visuelle des liens Contenu si partie active | Blocage router (`noActiveGameGuard` — déjà dans US-ANG-001) |
| Tests unitaires et d'intégration (couverture ≥ 70 %) | Déploiement / CI-CD |

---

## 🔍 Points de vigilance

### `forkJoin` et gestion partielle des erreurs

> ⛔ Applicable à la réouverture de `quizzes` et `games` : tant qu'ils sont bloqués, le dashboard n'appelle que `GET /api/v1/questions?limit=1`, sans `forkJoin` (CA-2, décision #69). L'appel unique gère son erreur seul (`—`, CA-5).

`forkJoin` annule tous les observables si l'un d'eux échoue. Pour afficher les données disponibles même en cas d'erreur partielle, chaque observable doit être protégé par `catchError(() => of(null))` avant d'entrer dans le `forkJoin`. Le composant affiche `—` pour les métriques dont la valeur est `null`.

### Buzzers connectés — source unique de vérité

Le compteur de buzzers ne doit **jamais** être lu depuis la réponse REST `GET /api/v1/games`. Il est exclusivement alimenté par `GameStateService.connectedBuzzers()`, lui-même alimenté par le `game_state_sync` qui répond à `request_game_state` (liste initiale), puis par les événements `buzzer_connected` et `buzzer_disconnected` (US-ANG-001 CA-27 à CA-33). Cette distinction est critique : la réponse REST représente l'état persisté, pas l'état temps réel des connexions. Deux exceptions d'affichage : en état « Déconnecté » (CA-26), le dashboard n'affiche plus cette source (CA-27) ; au premier démarrage, tant qu'aucun `game_state_sync` portant `connected_buzzers` n'a été accepté, il ne l'affiche pas non plus (CA-31, CA-32).

### Indicateur de connexion : trois états, deux fenêtres qui ne coïncident pas

L'indicateur suit le signal `WebSocketService.isConnected()` (vert, authentifié), `isReconnecting()` (orange, de l'appel d'ouverture de la socket jusqu'à `auth_success`, backoff compris) ou `isDisconnected()` (rouge, cause permanente, CA-26) : il n'y a pas de quatrième état (CA-24). Deux fenêtres sont voisines mais distinctes : l'orange dure jusqu'à `auth_success`, le `—` des buzzers jusqu'au premier `game_state_sync` portant `connected_buzzers` (CA-31, CA-32). Entre les deux, l'indicateur est vert et la métrique affiche encore `—` ; Angular envoie `request_game_state` à chaque `auth_success` (US-ANG-001 CA-32), la fenêtre est donc courte quand le hub répond. Elle ne l'est pas quand le hub réel envoie `connected_buzzers` en objets : le sync est rejeté (US-ANG-001 CA-30, décision #41) et le `—` reste jusqu'à la correction du hub (`DEBTS.md`). Un `4004` mène à `/error`, pas au dashboard : il ne produit aucun état de l'indicateur. L'adresse du serveur accompagne les trois états (CA-23, CA-24, CA-26) et la topbar n'existe que sur les pages protégées par `authGuard` (CA-35). La version du serveur (CA-25) suit la même pastille mais ne dépend d'aucun des trois états : elle reste visible en orange et en rouge, comme l'adresse, et ne s'efface pas à une coupure ; c'est l'appel REST, non la socket, qui la fournit.

### Bannière et `game_state_sync`

La bannière réagit à `GameStateService.isPiloting()` qui est un `computed` dérivé de `GameStateService.status()`. Ce signal est mis à jour lors de chaque `game_state_sync` complet reçu via WebSocket (un sync sans champs de partie ne le modifie pas, US-ANG-001 CA-31). Il n'est pas nécessaire d'écouter les événements WebSocket dans `DashboardComponent` — la réactivité est assurée par la chaîne Signal → `computed` → template `@if`. Le nom du quiz et le total ne viennent pas du sync : ils viennent de `GET /api/v1/quizzes/:id` (CA-6, décisions #91 et #92), `—` tant qu'ils sont inconnus (décision #93). Le statut s'y affiche en libellé français, celui du tableau de `StatusBadgeComponent` (décision #95) ; la progression est `—` seul tant que le total est inconnu, sans afficher `question_index` (décision #96).

### État « Déconnecté » et état périmé de `GameStateService`

Après une reprise du CA-9 dont l'ouverture lève l'exception (US-ANG-001 CA-35), `GameStateService` garde la dernière liste de buzzers et la dernière partie (US-ANG-001 CA-33 ne touche à rien à la fermeture) : `isPiloting()` peut rester `true` (si la dernière partie connue est `PENDING`, `OPEN` ou `QUESTION_*`, CA-6). En état « Déconnecté », le dashboard ignore ces données (CA-27 à CA-29) au lieu de les effacer : le service n'est pas modifié. Au démarrage (exception avant toute socket), le service est vide et le cas ne se pose pas.

### Appel à `GET /api/v1/health` : route publique, Bearer ignoré

`GET /api/v1/health` est un endpoint public (US-020 : aucune authentification, route hors du compteur de requêtes, jamais refusée en `429`). L'`authInterceptor` n'injecte le header que si `AuthService.getToken()` retourne une valeur non-null ; la topbar étant sous `authGuard`, le token existe toujours à la création du shell : **le header `Authorization: Bearer` part donc sur cet appel**, et le hub l'ignore (la route est enregistrée hors du plugin d'authentification : aucun `401`, même avec un token périmé). L'intercepteur n'est pas modifié : aucune liste d'URL publiques (décision #180).

L'appel part de `Shell`/`TopBar`, pas du `Dashboard` : la version suit la topbar sur toutes les pages protégées (CA-25, CA-35). Une version indisponible n'affiche rien et ne signale rien (CA-25) ; une panne de cet appel ne mène jamais à `/error`.

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [US-ANG-001 — Initialisation](US-ANG-001-init-session.md) | `AuthService`, `WebSocketService`, `GameStateService` |
| [US-010 — CRUD des parties (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-010-game-crud.md) | Format `GET /api/v1/games` (route absente du hub : CA-1, CA-3, CA-13 à CA-16 bloqués) |
| [US-008 — CRUD des quiz (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-008-quiz-crud.md) | Format `GET /api/v1/quizzes/:id` (CA-24 : `name`, `question_ids` ; route absente du hub : nom et total de la bannière bloqués, CA-6) |
| [US-020 — Health check (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-020-health-check.md) | Format `GET /api/v1/health` (livrée, PR #311 du hub) ; « Constats reportés » : route hors authentification et hors compteur de requêtes, `version` valant `"unknown"` si `package.json` est illisible |

---

**Dernière mise à jour** : 2026-12-12
**Statut** : Partiellement implémentée (2026-12-09 : CA-20 est complet, les six liens de la sidebar sont affichés depuis `feat(sounds): list the jingles`, décision #227 ; les mentions plus bas de liens « bloqués et absents du DOM » sont antérieures) : `features/dashboard/dashboard.ts` rend le titre, les quatre métriques (CA-3), dont « Buzzers connectés » (CA-3 part buzzers, CA-10 à CA-12, CA-31, CA-32 ; `GameStateService.buzzersKnown`, décision #72), et la carte « Buzzers ». « Buzzers connectés » et la carte sont masquées en état « Déconnecté » en lisant `WebSocketService.isDisconnected()` (CA-27 part buzzers : `—`, carte vide, sous-titre sans nom ; décision #75) ; `WebSocketService` expose `isConnected()`, `isReconnecting()` et `isDisconnected()` (CA-23, CA-24, CA-26 et CA-34, part service ; décision #74) ; la topbar (`core/layout/top-bar.ts`, rendue par `core/layout/shell.ts`, route parente sans chemin sous `authGuard` dans `app.routes.ts`, dont `/dashboard` et `/content/themes` (enfant du parent `content`, sans guard) sont les descendants ; décisions #81 et #101) lit ces trois signaux et affiche l'indicateur à trois états et l'adresse du serveur (`core/websocket/server-address.ts`, jeton `SERVER_ADDRESS` ; décisions #82 et #83) : CA-23, CA-24, CA-26 part affichage, CA-30, CA-33, CA-34 part affichage et CA-35 ; le bouton « Nouvelle partie » (CA-17 à CA-19 et la part « bouton » de CA-29 ; `features/dashboard/dashboard.ts` et `dashboard.html`, composant partagé `shared/ui/button`, `ToastService.add()` pour le toast de 4 s, `Router.navigate(['/games/new'])` ; décisions #98 à #100) est implémenté ; la route `/games/new` existe depuis US-ANG-006 (`feat(games): list the games with their quiz, status and date` et suivants ; texte d'origine : « n'existe pas », #99), et le refus de `ToastService.add()` à 5 toasts n'est pas géré (#100) ; la sidebar (`core/layout/sidebar.ts`, rendue par `Shell` ; CA-20 pour « Tableau de bord » et « Thèmes », lien actif en évidence ; décisions #106 à #108) est implémentée, les quatre autres liens restent bloqués et absents du DOM ; la désactivation des liens du groupe Contenu pendant une partie (CA-21 ; `core/layout/sidebar.ts`, lit `GameStateService.isPiloting()` ; seul « Thèmes » est concerné, les autres liens sont absents du DOM) et la part sidebar de CA-29 (actifs en « Déconnecté », `WebSocketService.isDisconnected()`) sont implémentées, décisions #109 à #111, non vues dans un navigateur ; `noActiveGameGuard` (CA-22 et la part guard de CA-29 ; `core/game-state/no-active-game.guard.ts`, posé sur le parent `content` de `app.routes.ts` ; décisions #112 à #114 ; redirection vers `/pilot/lobby` ou `/pilot/play` (`activeGameRoute`, décision #262), non vue dans un navigateur) est implémenté, pour l'entrée dans `content` et entre deux pages de contenu (`canActivateChild`) ; implémenté le 2026-11-26 (`feat(questions): list the questions with their total`, décisions #117, #118, #122 et #123, non vu dans un navigateur) : le guard rejoué entre deux pages de contenu (CA-22, `canActivateChild` sur `content`) et le lien « Questions » de la sidebar, vers `/content/questions` (CA-20, CA-21 et CA-29, mêmes règles que « Thèmes », liens de contenu rendus par une boucle sur `contentLinks` dont l'état actif vient de `isActive`) ; implémenté le 2026-11-26 (`fix(layout): keep the Themes link highlighted while a game is in progress`, décisions #116 et #119, non vu dans un navigateur) : le lien « Thèmes » désactivé qui reste mis en évidence pendant une partie (CA-20 et CA-21, `isActive` dans `core/layout/sidebar.ts`) ; la page de contenu déjà ouverte qui reste inchangée quand une partie démarre (CA-21 et CA-22) est le comportement du code actuel, sans test dédié ; le reste de l'US est spécifié, non implémenté ou bloqué (voir les marquages). Sidebar, cibles des six liens, lien absent du DOM et emplacement dans `Shell` : décisions #101 à #104 ; vérifié le 2026-11-25, `a6d2083` : `app.routes.ts` ne portait que `dashboard` et `themes` sous `Shell` (qui ne rendait alors que `<app-top-bar />` et `<router-outlet />` ; il rend maintenant aussi `<app-sidebar />`) ; `fix(themes): serve the themes list under /content/themes` a migré `themes` vers `/content/themes` (CA-22 part « préfixe `/content/*` », décision #101 ; l'ancienne URL `/themes` n'existe plus, sans redirection), sous un parent `content` sans `noActiveGameGuard` (CA-22 part guard, non implémentée) ; aucune autre route `/content/*`, ni `/games`. Bannière (CA-6, CA-7, CA-9, CA-28 et CA-31 part bannière ; décisions #91 à #97) : implémentée dans `features/dashboard/dashboard.ts` et `dashboard.html`, avec le statut en libellé français par un mapping local (#95, #97), le nom du quiz lu par `QuizService.getById()` (`feat(dashboard): show the quiz name in the active game banner`, décision #259, non vu dans un navigateur) et la progression `Question N / total` (`feat(dashboard): show the question progression in the active game banner`, décisions #260 et #261, non vu dans un navigateur) ; le bouton « Reprendre le pilotage » (CA-8, `feat(dashboard): resume the piloting from the active game banner`, décision #262, non vu dans un navigateur) est implémenté. Implémentés le 2026-12-05 (`feat(dashboard): show the latest games`, décision #201, non vus dans un navigateur) : CA-1, CA-13 et CA-16 et la part « liste » de CA-4 et CA-5 (`features/dashboard/latest-games.ts`, rendu par `Dashboard` ; `GET /api/v1/games?page=1&limit=4` et `GET /api/v1/quizzes?limit=100`, indépendants) ; repoussés par le jalon Parties : CA-14 (#185, US-013) et CA-15 (#182, US-019) ; CA-25 (`GET /api/v1/health`, US-020, livrée par la PR #311 du hub) rouvert le 2026-12-02 (`docs(specs): reopen the hub version criterion of the dashboard`, décision #180), implémenté le 2026-12-03 (`feat(dashboard): show the hub version on the dashboard`, décision #181 : `HealthService` dans `core/health/`, `TopBar` et `top-bar.html`, non vu dans un navigateur) ; CA-2 (`forkJoin`, `quizzes` US-008), CA-3, CA-4 et CA-5 pour leur part « Quiz » et « Parties jouées ». Non bloqué et implémenté : l'appel `GET /api/v1/questions?limit=1` (`features/questions/question.service.ts`, `QuestionService.count()`, décision #84) et la métrique « Questions » (CA-2 part questions, CA-3, CA-4 et CA-5 part questions ; indicateur de chargement, `—` sur erreur ; décision #85), tandis que « Quiz » et « Parties jouées » affichent `—` sans appel (CA-3, décision #67). Définition d'`isActive()` et d'`isPiloting()` (quels statuts comptent comme pilotage), destination de `noActiveGameGuard` et pose de `activeGameGuard` : décisions #86 à #89, spécifiées dans `ARCHITECTURE-TECHNIQUE-ANGULAR.md` ; `status()`, `isActive()` et `isPiloting()` sont exposés par `GameStateService` (décision #90), lus par la bannière, la sidebar et les guards `activeGameGuard`, `startedGameGuard`, `noActiveGameGuard` et `completedGameGuard`, posés dans `app.routes.ts` avec `/pilot/lobby`, `/pilot/play` et `/pilot/results`
**Sprint** : 1
