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
| CA-1 | Au chargement du composant, `GET /api/v1/games?page=1&limit=4` est appelé pour charger les 4 dernières parties | Tri serveur par date décroissante — les 4 premières entrées de la réponse sont affichées (`features/dashboard/latest-games.ts`, décision #201) |
| CA-2 | `GET /api/v1/quizzes?page=1&limit=1` et `GET /api/v1/questions?limit=1` sont appelés en parallèle pour obtenir les compteurs | Un appel de chaque à l'ouverture du dashboard ; aucun n'attend l'autre, et chacun s'affiche dès sa réponse (d'où l'abandon du `forkJoin` prévu, qui attend le dernier). « Parties jouées » n'a pas d'appel à elle : elle se lit sur celui de la liste (CA-1, CA-3). **Rouvert le 2027-01-02** (décision #355, qui remplace #67 et #69) |
| CA-3 | Les 4 métriques affichées sont : buzzers connectés, nombre de quiz, nombre de questions, nombre de parties jouées | Buzzers : depuis `GameStateService.connectedBuzzers()` (signal, temps réel ; liste de chaînes : les usernames, US-ANG-001 CA-30). Questions et quiz : le `total` de leur appel (CA-2). **Parties jouées (décision #355) :** les parties finies, `COMPLETED` ou `IN_ERROR` ; une partie en attente ou en cours ne compte pas. Lu sur la réponse de `GET /api/v1/games?page=1&limit=4` (CA-1) : le `total` du hub compte tous les statuts, et une seule partie peut être en cours à la fois (hub US-010 CA-7), donc la plus récente ; c'est `total` moins un quand la première partie de la liste est en cours. Comme la liste, les totaux sont lus à l'ouverture du dashboard et ne bougent plus ensuite |
| CA-4 | Pendant le chargement, un état de chargement est affiché à la place des métriques et de la liste | Indicateur visuel — pas de skeleton élaboré (KISS). Chaque métrique a le sien, tant que son appel n'a pas répondu : « Quiz », « Questions » (CA-2) et « Parties jouées » (appel `games`, CA-1). « Buzzers connectés » n'en a pas (CA-31). **Part « liste » implémentée le 2026-12-05 (#201)** : indicateur tant que l'appel `games` n'a pas répondu (`quizzes` n'est plus lu, #349) |
| CA-5 | En cas d'erreur sur un appel REST, les métriques concernées affichent `—` sans bloquer le reste de l'affichage | Chaque appel gère son erreur indépendamment : « Quiz » et « Questions » pour le leur ; sur erreur de `games`, « Parties jouées » et la liste affichent `—`. **Part « liste » implémentée le 2026-12-05 (#201)** ; le nom du quiz vient de la même réponse (`quiz_name`, #349) |

### Bannière de partie active

| # | Critère | Résultat attendu |
|---|---|---|
| CA-6 | Si `GameStateService.isPiloting()` est `true`, la bannière de partie active, violette et rose (maquette `quiz-buzzer-dashboard.html`, décision #353), est affichée avec le nom du quiz, le statut et la progression (`Question N / total`) | `GameStateService.state()` fournit seulement `gameId`, `status`, `questionIndex` et `quizId` : ni le nom du quiz ni le total. **Nom (décision #91) :** champ `name` de la réponse de `GET /api/v1/quizzes/:id` (US-008 CA-24 du hub), appelé avec le `quizId` de `state()`. **Total (décision #92) :** nombre d'éléments du tableau `question_ids` de la même réponse (un seul appel donne le nom et le total) ; le total vient du quiz, pas de la partie ; `question_index` vient de `state()`. **Statut (décision #95) :** le libellé français du tableau de mapping de `StatusBadgeComponent` (`PENDING` → « En attente » ; `OPEN` et `QUESTION_*` → « En cours »), jamais la valeur brute du `GameStatus`, jamais un libellé fixe « Partie en cours ». **Progression (décision #96) :** la forme `Question N / total` quand le total est connu ; tant que le total est inconnu, `—` seul pour toute la progression, l'index n'est pas affiché sans le total. **Base de `question_index` (décision #260) :** le hub numérote à partir de 0 (`GAM_CURRENT_QUESTION_INDEX` vaut 0 par défaut ; hub, US-011 décision #131) ; la bannière affiche `Question N / total` avec N = `question_index + 1` (même texte et même conversion que le pilotage, décision #157). **Avant la première question :** en `PENDING`, la progression est `—` seul ; dès `OPEN`, elle affiche `Question N / total` (en `OPEN`, N est la prochaine question à lancer : « Question 1 » avant la première, « Question 2 » une fois la première jouée ; après la dernière, N reste au total le temps que le hub termine la partie ; décision #352). **Nom du quiz : implémenté (décision #259)** : lu par `QuizService.getById()` au `quizId` de `state()`, seulement quand la bannière est affichée, sans relecture tant que le `quizId` ne change pas. **Progression : implémentée (décision #261)** : le total est `question_ids.length` de la même lecture que le nom (un seul appel), `Question N / total` en `OPEN` et `QUESTION_*` ; en `OPEN`, `state().questionIndex` tient la dernière question jouée, `null` avant la première (décision #306) : N est donc cet indice + 2, ou 1 (décision #352, prouvé par `dashboard.spec.ts` et l'e2e `resume-game.spec.ts`), `—` seul en `PENDING` et tant que le total est inconnu ; à un changement de `quizId`, ni l'ancien nom ni l'ancien total ne restent affichés. **Tant que le nom ou le total ne sont pas connus (chargement en cours, échec de l'appel, pas de `quizId` ; décisions #93 et #96) :** la bannière reste visible, avec le statut (décision #95), et affiche `—` à la place du nom (sans toast ni message) et `—` seul pour toute la progression (précédent du CA-5) ; elle n'est jamais masquée pour cette raison (seuls CA-7, CA-28 et CA-31 la masquent). `isPiloting()` est vrai pour `PENDING`, `OPEN` et `QUESTION_*`, faux pour `null`, `COMPLETED` et `IN_ERROR` : la bannière est absente pour ces trois derniers (décisions #86 à #88). Exception : en état « Déconnecté », la bannière est absente quel que soit `isPiloting()` (CA-28) |
| CA-7 | Si `GameStateService.isPiloting()` est `false`, la bannière est absente | Aucun élément résiduel dans le DOM |
| CA-8 | Le bouton "Reprendre le pilotage" de la bannière navigue vers `/pilot/lobby` si `status === 'PENDING'`, vers `/pilot/play` si `status` est `OPEN` ou un état `QUESTION_*` | Routage conditionnel sur le signal `GameStateService.status()`. **Implémenté (décision #262, qui lève #94)** : le bouton (rose `.active-game-button` de la maquette, décision #353, icône `play`, `data-testid="resume-piloting-button"`) est dans la bannière et vit et meurt avec elle (absent en `COMPLETED`, `IN_ERROR`, « Déconnecté » et avant le premier sync, CA-28 et CA-31 : aucun élément résiduel dans le DOM). La règle de destination est lue d'un seul endroit, `activeGameRoute()` (`core/game-state/active-game-route.ts`), par le bouton et par `noActiveGameGuard` (CA-22, décision #89) |
| CA-9 | La bannière se met à jour en temps réel si une partie est créée ou démarrée depuis un autre onglet | `GameStateService` est mis à jour par `dispatch()` d'un `game_state_sync` complet (US-ANG-001 CA-20 : sync du hub après `auth_success` ou réponse à `request_game_state`) — le composant réagit via `computed`. Un `game_state_sync` sans champs de partie ne touche pas la bannière (US-ANG-001 CA-31) |

### Compteur de buzzers en temps réel

| # | Critère | Résultat attendu |
|---|---|---|
| CA-10 | La métrique "Buzzers connectés" reflète `GameStateService.connectedBuzzers().length` | Mise à jour instantanée sur tout changement du signal — aucun polling : liste initiale par `request_game_state`, puis `buzzer_connected` / `buzzer_disconnected` (US-ANG-001 CA-27 à CA-29). Exceptions : en état « Déconnecté », la métrique affiche `—` (CA-27) ; tant que la liste n'a jamais été reçue, elle affiche `—` aussi (CA-31) |
| CA-11 | Le sous-titre de la métrique liste les usernames des buzzers connectés, séparés par une virgule, tronqués à 3 noms si plus de 3 | Au-delà : `alice, bob, charlie +2`. Liste connue et vide : « aucun connecté » (maquette, décision #354) |
| CA-12 | La liste des buzzers connectés dans la carte dédiée se met à jour en temps réel | Même source : `GameStateService.connectedBuzzers()` (usernames, US-ANG-001 CA-30). Pendant une coupure de la socket, la dernière liste reste affichée et « Reconnexion… » (CA-24) signale qu'elle peut être périmée (US-ANG-001 CA-33). En état « Déconnecté », la carte est vide (CA-27), comme tant que la liste n'a jamais été reçue (CA-31). **Maquette (décision #354) :** l'en-tête de la carte compte les buzzers sur dix (« 2 / 10 »), chaque ligne porte un rond avec l'initiale du username et un point vert ; une liste connue et vide affiche « Aucun buzzer connecté », « En attente de connexion ». Liste inconnue ou « Déconnecté » : ni compteur ni message |

### Liste des dernières parties

| # | Critère | Résultat attendu |
|---|---|---|
| CA-13 | La liste affiche les 4 dernières parties avec nom de la partie (`quiz_name` de `GET /api/v1/games`, même si le quiz est supprimé depuis, #349), statut, date formatée | Statut rendu par `StatusBadgeComponent` avec couleur appropriée par statut. Sans aucune partie, le widget « Dernières parties » reste visible et sa liste est vide, sans message (#68, #201). **Maquette (décision #354) :** la date est suivie du nombre de joueurs (« · 2 joueurs », `participants` de la même réponse), la ligne d'une partie démarrée (`OPEN`, `QUESTION_*`) a un fond rosé, et l'en-tête de la carte porte le lien « Toutes les parties » vers `/games` |
| CA-14 | Un clic sur "Voir" redirige vers `/games/:id/results` si la partie est `COMPLETED` ou `IN_ERROR` (résultats partiels) | Navigation Angular Router ; même règle que US-ANG-006 CA-4, écrite une fois (décision #322) |
| CA-15 | Un clic sur « Voir » d'une partie `OPEN` la reprend et ouvre `/pilot/play` | Même règle que US-ANG-006 CA-6, écrite une fois et servie aux deux écrans (décision #306) : reprise par `request_game_state`, même toast d'échec. Une partie `QUESTION_*` n'a pas de « Voir » |
| CA-16 | Un clic sur "Voir" redirige vers `/pilot/lobby` si la partie est `PENDING` | La partie est relue avant la navigation ; statut lu différent de `PENDING` ou échec : toast « La partie n'a pas pu être ouverte », rien d'hydraté (même règle que US-ANG-006 CA-5, décision #201) |

### Bouton "Nouvelle partie"

| # | Critère | Résultat attendu |
|---|---|---|
| CA-17 | Le bouton "Nouvelle partie" est visible en permanence dans l'en-tête de la page : violet avec un « + », ou gris avec un cadenas et l'infobulle « Une partie est déjà en cours » pendant une partie | Toujours présent. **Aspect (décision #353)** : même condition que le clic (CA-18, CA-29) ; le bouton gris est `aria-disabled`, pas `disabled`, et reste cliquable |
| CA-18 | Si `GameStateService.isPiloting()` est `true`, un clic sur "Nouvelle partie" affiche un toast d'avertissement "Une partie est déjà en cours" et ne navigue pas | Aucune navigation — le toast disparaît après 4 secondes. `isPiloting()` : voir CA-6 (faux en `COMPLETED` et `IN_ERROR` : le toast n'est pas affiché et le clic navigue, décisions #87 et #88). Exception : en état « Déconnecté », `isPiloting()` est ignoré (CA-29) |
| CA-19 | Si `GameStateService.isPiloting()` est `false`, un clic navigue vers `/games/new` | Navigation Angular Router |

### Navigation latérale

| # | Critère | Résultat attendu |
|---|---|---|
| CA-20 | La sidebar affiche les liens vers Tableau de bord, Thèmes, Questions, Quiz, Jingles, Toutes les parties | Rendue par `Shell` (`core/layout/shell.ts`), donc sur toutes les pages sous `authGuard`, `/pilot/*` comprises : même règle que la topbar (CA-35, décision #104). **Cibles (décisions #101 et #102) :** `/dashboard`, `/content/themes`, `/content/questions`, `/content/quizzes`, `/content/sounds` (libellé « Jingles ») et `/games`. **Lien actif :** il suit la route courante, verrouillé ou non (CA-21, décision #116), et porte la classe `active` et `aria-current="page"` ; « Toutes les parties » ne l'est que sur `/games` exactement et n'est jamais verrouillé (#193). Complété par « Nouvelle partie » et « Pilotage » (CA-37), les compteurs (CA-36), l'habillage de la maquette (CA-38) et « Ajouter un buzzer » (US-ANG-012 CA-1) |
| CA-21 | Les liens du groupe Contenu (Thèmes, Questions, Quiz, Jingles) sont visuellement désactivés et non cliquables si `GameStateService.isPiloting()` est `true` | Style `opacity: 0.4; pointer-events: none`, ni `routerLink` ni `href` (inactivable au clavier, #109), `aria-disabled="true"`, info-bulle « Indisponible pendant une partie » portée par l'élément englobant (#110). `isPiloting()` : voir CA-6 (faux en `COMPLETED` et `IN_ERROR` : les liens restent actifs, décisions #87 et #88). Exception : en état « Déconnecté », `isPiloting()` est ignoré (CA-29). **Page de contenu déjà ouverte (décision #115) :** si la partie démarre alors que l'utilisateur est déjà sur une page `/content/*`, la page reste inchangée et utilisable, sans redirection ni toast ; seule la sidebar se verrouille. **Lien actif et grisé (décision #116) :** le lien de la route courante reste mis en évidence quand il est désactivé ; l'état actif se dérive de l'URL, pas d'un `routerLink` (`sidebar.spec.ts`, `app.routes.spec.ts`) |
| CA-22 | Si une tentative de navigation directe vers une route `/content/*` est effectuée alors que `GameStateService.isPiloting()` est `true`, `noActiveGameGuard` redirige vers `/pilot/lobby` si `status()` vaut `PENDING`, sinon vers `/pilot/play` | Même règle de destination que le bouton de la bannière (CA-8, décision #89). Le guard (`core/game-state/no-active-game.guard.ts`) est posé en `canActivateChild` sur le parent `content` : il joue à l'entrée et d'une page de contenu à une autre (décisions #117 et #118), pas pour une page déjà ouverte (CA-21, décision #115). **Après un rechargement ou par l'adresse (décision #356)** : rien n'est encore connu, le guard attend le premier `game_state_sync` (10 s au plus) avant de décider ; sans réponse du hub, la page de contenu s'ouvre. `isPiloting()` : voir CA-6 (faux en `COMPLETED` et `IN_ERROR` : pas de redirection). Exception : en état « Déconnecté », aucune partie n'est connue (CA-29) |
| CA-36 | Chacun des liens Thèmes, Questions, Quiz et Jingles de la sidebar affiche le total de sa liste, lu sur le hub à chaque fin de navigation du routeur | **Ajouté le 2026-12-13** (choix d'Olivier aux cartes de la porte 1 de `feat(layout): align the sidebar with the mockup`, décision #268 ; maquette `quiz-buzzer-shell.html`, `#shell-1`). Source : le `total` de la réponse paginée d'un `GET` à `limit=1` de chaque liste (`/api/v1/themes`, `/api/v1/questions`, `/api/v1/quizzes`, `/api/v1/sounds` ; hub US-004, US-005, US-008, US-017). Relu à chaque `NavigationEnd`, quelle que soit la page. **`—`** tant que la lecture est en cours (y compris pendant une relecture : l'ancienne valeur n'est pas gardée) et quand elle échoue (réseau, `4xx`, `5xx`), sans toast ni message ; une lecture abandonnée par la navigation suivante n'est pas attendue. Chaque compteur est indépendant : l'échec de l'un ne change rien aux autres. Lien verrouillé (CA-21) : le cadenas remplace le compteur (CA-38) ; en « Déconnecté », le compteur reste affiché (CA-29). **Implémenté le 2026-12-13** (`feat(layout): align the sidebar with the mockup`, décision #269) : `sidebar.spec.ts`, bloc `the counters of the content links` ; vu dans un navigateur (capture de la PR) |
| CA-37 | Le groupe « Parties » de la sidebar affiche « Toutes les parties » puis « Nouvelle partie », qui mène à `/games/new` ; pendant une partie, « Pilotage », avec la pastille « LIVE », remplace « Nouvelle partie » | **Ajouté le 2026-12-13** (choix d'Olivier aux cartes de la porte 1 de `feat(layout): align the sidebar with the mockup`, décision #268 ; maquette `quiz-buzzer-shell.html`, `#shell-1` et `#shell-2`). **Pendant une partie :** même condition que le verrou du CA-21, `isPiloting()` vrai et état autre que « Déconnecté » (CA-29) ; « Nouvelle partie » est alors absent du DOM. « Pilotage » (icône `gamepad-2`, pastille « LIVE » sur fond `--accent-vivid`, texte blanc) mène où mène la bannière : `activeGameRoute(status())`, `/pilot/lobby` en `PENDING`, `/pilot/play` sinon (CA-8, décision #262). **Mise en évidence :** « Nouvelle partie » sur `/games/new` ; « Pilotage » sur toute page `/pilot/*` ; « Toutes les parties » inchangé (`/games` exactement, CA-20). Ni l'un ni l'autre n'est jamais verrouillé. **Implémenté le 2026-12-13** (`feat(layout): align the sidebar with the mockup`, décision #269) : `sidebar.spec.ts`, blocs `the "Nouvelle partie" link` et `the "Pilotage" link while a game is in progress` ; vu dans un navigateur sur une partie `PENDING` (capture de la PR) |
| CA-38 | La sidebar reprend l'habillage de la maquette : en-tête (logo, « Quiz Buzzer », « Hub de pilotage »), intitulés de groupes « Général », « Contenu », « Parties », une icône par lien, un cadenas à la place du compteur sur un lien de contenu verrouillé | **Ajouté le 2026-12-13** (visuel inerte, repris d'office par la décision #267 ; liste fixée à la porte 1, décision #268). Icônes Lucide : `layout-dashboard`, `folder-tree`, `circle-help`, `book-open`, `music-2`, `trophy`, `plus-circle`, `gamepad-2` ; cadenas `lock` 12 px ; logo `zap` sur un carré 36 × 36 en dégradé `--accent-primary` → `--accent-vivid`. Liste à plat (le « parent dépliable » du design system § 5 est contredit par `shell.html`). Non repris : carte « Partie en cours », pied utilisateur, mode compact (dettes, décision #268). L'opacité d'un lien verrouillé reste celle du CA-21 (0.4 ; la maquette dit 0.35). **Implémenté le 2026-12-13** (`feat(layout): align the sidebar with the mockup`, décision #269) ; vu dans un navigateur (capture de la PR) |

### Statut de connexion serveur

| # | Critère | Résultat attendu |
|---|---|---|
| CA-23 | La topbar affiche l'adresse du serveur et un indicateur vert "Connecté" quand la session est authentifiée : la socket est ouverte et `auth_success` a été reçu | État lu depuis `WebSocketService.isConnected()` (signal), vrai à `auth_success`, faux dès que la socket se ferme. Une socket ouverte dont `auth_success` n'est pas encore reçu n'est pas « Connecté » (CA-24). Le renouvellement de token d'une session déjà authentifiée ne change pas le vert (CA-34). **Adresse du serveur :** celle du **hub**, valeur dédiée `environment.hubAddress` (`localhost:3000`), affichée telle quelle à côté de l'indicateur ; ce n'est pas celle du proxy que joint `wsUrl` (US-ANG-013 CA-11, décision #334, qui remplace la règle « `hôte:port` tiré de `wsUrl` » des décisions #76, #79 et #80). L'adresse est la même dans les trois états (CA-24, CA-26, décision #77) |
| CA-24 | L'indicateur est l'orange "Reconnexion…" dès que l'ouverture de la socket est appelée et tant que `auth_success` n'est pas reçu, quelle qu'en soit la raison : premier démarrage, démarrage avec hub éteint (boucle de reprise, US-ANG-001 CA-9), reprise après coupure. Il l'est aussi pendant l'attente du backoff entre deux tentatives, la reprise étant alors en cours | État lu depuis `WebSocketService.isReconnecting()` (signal) : vrai de l'appel d'ouverture de la socket jusqu'à `auth_success`, d'une tentative à la suivante (reprise indéfinie, US-ANG-001 CA-9) ; jamais vrai en même temps que `isConnected()`. Trois états et pas de quatrième : vert = authentifié (CA-23), rouge « Déconnecté » = cause permanente (CA-26), orange = tout le reste. Au tout premier démarrage, le libellé « Reconnexion… » est un peu imprécis (rien n'a été perdu) : assumé (décision #61). La topbar affiche aussi l'adresse du serveur à côté de l'orange, comme au vert (CA-23) et au rouge (CA-26) (décision #77) |
| CA-25 | `GET /api/v1/health` est appelé par `Shell`/`TopBar` (et non par le `Dashboard`) : à la création du shell, donc une fois par chargement de l'application, plus une fois après un retour depuis `/error` (qui recrée le shell) ; puis rappelé à chaque retour à « Connecté » après une coupure (front montant de `WebSocketService.isConnected()` ; ni le premier passage à « Connecté », déjà couvert par l'appel de la création, ni le renouvellement de token `auth_refresh`, qui ne change pas `isConnected()`, CA-34). Le header `Authorization` peut accompagner l'appel (voir « Appel à `GET /api/v1/health` ») | La version du serveur est affichée dans la pastille de la topbar, **après l'adresse du serveur**, séparée par « · » : `· hub v1.0.0` (« hub » la distingue de la version de l'application, CA-42, décision #363 ; préfixe « v » collé à la valeur du champ `version` de la réponse, US-020 CA-4). Même emplacement que l'adresse : sur toutes les pages protégées par `authGuard`, `/pilot/*` comprises, jamais sur `/error` (CA-35) ; aucun `title`, aucune infobulle (CA-30, décision #83). **Indisponible (décision #180) :** tant que la réponse n'est pas arrivée, sur échec (réseau coupé, hub éteint, `404`, `4xx`, `5xx`, corps non JSON) et quand la valeur reçue n'est pas une chaîne non vide ou vaut `"unknown"` (repli du hub, US-020), **rien n'est affiché** : aucun élément dans le DOM, ni `—`, ni toast, ni navigation vers `/error`. Après un rappel en échec ou indisponible, la dernière version connue reste affichée. **Indépendante de l'indicateur :** la version est visible dans les trois états (Connecté, Reconnexion…, Déconnecté) et n'est jamais effacée hors rechargement (précédents CA-27, CA-31, CA-12 et décision #77). Seule `version` est lue (`status`, `uptime_seconds` et `timestamp` sont ignorés). Aucun délai maximal sur l'appel, aucun repli vers `/health` (route qui n'existe plus côté hub). **Implémenté le 2026-12-03** (`feat(dashboard): show the hub version on the dashboard`, décision #181) : `core/health/health.service.ts` (`HealthService`, racine, `hubVersion()` en lecture seule, `refresh()`) ; `TopBar` l'appelle à sa création et à chaque retour à « Connecté » après une coupure qu'elle a vue ; `top-bar.html` rend `· hub v{version}` (`· v{version}` avant la décision #363) après l'adresse, sans `title`. Prouvé par `health.service.spec.ts`, `top-bar.spec.ts`, `app.routes.spec.ts` et `app.config.whole-game.spec.ts` ; non vu dans un navigateur (`DEBTS.md`) |
| CA-26 | Quand aucune socket n'est ouverte et qu'aucune reprise n'est en cours, c'est-à-dire quand l'ouverture de la socket a levé une exception (US-ANG-001 CA-35), au démarrage comme dans la reprise du CA-9, la topbar affiche l'adresse du serveur et un indicateur rouge « Déconnecté » | Troisième état, distinct du vert « Connecté » (CA-23) et de l'orange « Reconnexion… » (CA-24), qui ne changent pas. État lu depuis `WebSocketService.isDisconnected()` (signal), vrai à partir de l'exception et jusqu'au rechargement de l'application : aucune reprise ne le fait retomber. L'adresse suit la règle du CA-23. Ce rouge naît d'une exception de `new WebSocket(wsUrl)`, dont la cause typique est une `wsUrl` invalide : l'adresse affichée reste celle du hub (CA-23) |
| CA-27 | En état « Déconnecté », la métrique « Buzzers connectés » affiche `—` (précédent du CA-5), la carte de la liste des buzzers (CA-12) est vide et le sous-titre de la métrique (CA-11) ne liste aucun nom | Vaut dans tous les cas « Déconnecté », y compris après une reprise du CA-9 qui a levé l'exception : aucune dernière liste n'est conservée à l'affichage. Le dashboard n'affiche pas `GameStateService.connectedBuzzers()` dans cet état ; la donnée tenue par le service n'est pas modifiée (US-ANG-001 CA-33 reste valable pour la simple coupure avec reprise en cours, CA-12). Les métriques et la liste issues du REST (CA-1 à CA-5, CA-13) ne dépendent pas de l'état de la socket |
| CA-28 | En état « Déconnecté », la bannière de partie active est absente | Dérogation au CA-6 : la bannière est absente même si `GameStateService.isPiloting()` est `true`, le dashboard ignorant un état périmé. Aucun élément résiduel dans le DOM (CA-7) |
| CA-29 | En état « Déconnecté », le dashboard lit CA-18, CA-21 et CA-22 comme si aucune partie n'était connue, quelle que soit la valeur de `GameStateService.isPiloting()` ou de `state()` | Dérogation au CA-18 : « Nouvelle partie » reste visible (CA-17), n'affiche pas le toast « Une partie est déjà en cours » et navigue vers `/games/new` (CA-19). Dérogation au CA-21 : les liens du groupe Contenu restent actifs. **Part sidebar implémentée le 2026-11-26** (décision #111) : `Sidebar` calcule `isPiloting() && !isDisconnected()`, « Thèmes » reste actif en « Déconnecté » quelle que soit la valeur de `isPiloting()`. **Part guard implémentée le 2026-11-26** (décision #112) : `noActiveGameGuard` lit `WebSocketService.isDisconnected()` et laisse passer avant toute lecture du statut. `noActiveGameGuard` (CA-22) est lu de même : aucune redirection (ni vers `/pilot/lobby` ni vers `/pilot/play`). Un éventuel conflit avec une partie réellement active est arbitré par le hub (réponse 409 `ACTIVE_GAME_EXISTS`, US-010 CA-7 du hub) |
| CA-30 | L'indicateur « Déconnecté » est un libellé seul | Sans action, sans infobulle et sans bouton « Réessayer » : cohérent avec US-ANG-001 CA-35, la cause étant permanente et aucune reprise n'étant tentée |
| CA-31 | Au premier démarrage, tant qu'aucun `game_state_sync` portant `connected_buzzers` n'a été accepté (CA-32), la liste des buzzers est inconnue : la métrique « Buzzers connectés » affiche `—`, la carte de la liste (CA-12) est vide, le sous-titre de la métrique (CA-11) ne liste aucun nom et la bannière est absente | Aligné sur CA-27 et CA-28 : un `0` serait faux tant que la liste est inconnue (précédent du CA-5). Vaut quelle que soit la couleur de l'indicateur, orange (CA-24) ou vert entre `auth_success` et le premier sync. Vaut seulement avant la première liste connue : ensuite CA-12 (dernière liste conservée pendant une coupure) s'applique. Les métriques et la liste issues du REST ne dépendent pas de cet état (CA-5, CA-27) |
| CA-32 | Ce qui lève l'état du CA-31 : tout `game_state_sync` accepté qui porte `connected_buzzers`, complet ou partiel au sens d'US-ANG-001 CA-31, même si la liste est vide | Liste vide : la métrique affiche alors `0`, correct car la liste est connue. Ne le lèvent pas : un sync sans `connected_buzzers`, un sync rejeté (US-ANG-001 CA-20, décisions #41 à #43, qui ne change rien) ni un `buzzer_connected` ou `buzzer_disconnected` seul. La bannière, elle, dépend toujours d'un sync complet (CA-6, CA-9). Une fois la liste connue, l'état du CA-31 ne retombe jamais (CA-12 s'applique), sauf « Déconnecté » (CA-27), qui prime |
| CA-33 | Si `auth_success` n'arrive jamais (hub éteint avec reprise indéfinie, ou hub qui accepte la socket sans répondre), l'indicateur reste orange « Reconnexion… » sans limite de durée, et le `—` et la carte vide du CA-31 restent | Cohérent avec US-ANG-001 CA-9 (reprise indéfinie). Aucun délai maximal n'est spécifié : ni passage au rouge, ni page d'erreur. Le hub muet après l'ouverture de la socket n'a pas de garde-fou : dette (`DEBTS.md`), décision #63 |
| CA-34 | Pendant le renouvellement de token d'une session authentifiée (`auth_refresh` envoyé, `auth_success` à venir, US-ANG-001 CA-13, CA-14 et CA-32), l'indicateur reste vert « Connecté » | La socket est ouverte et déjà authentifiée : `isReconnecting()` ne dépend que des ouvertures de socket, jamais de `auth_refresh`, et `isConnected()` reste vrai. Un échec du refresh qui ferme la socket (US-ANG-001 CA-15) passe par la reprise, donc par l'orange (CA-24) |
| CA-35 | La topbar est affichée sur toutes les pages protégées par `authGuard`. Elle n'est jamais affichée sur `/error` ni sur `/playground` | Valable pour l'indicateur (CA-23, CA-24, CA-26, CA-30) et l'adresse du serveur, dans les trois états (CA-23, décision #77), et pour la version du serveur (CA-25, décision #180). La règle suit la protection de la route par `authGuard`, pas une liste de pages : une future page protégée porte la topbar sans nouveau critère. Un `4004` mène à `/error` : aucune topbar, donc aucun état de l'indicateur (« Points de vigilance », décision #74). Décision #78. Le découpage (shell, composant partagé) n'est pas observable : il est laissé à la mise en œuvre (`DEBTS.md`) |
| CA-39 | La topbar affiche à gauche un fil d'Ariane : « Accueil », puis la section, puis la page courante, mis à jour à chaque navigation | **Ajouté le 2026-12-13** (choix d'Olivier aux cartes de la porte 1 de `feat(layout): align the top bar with the mockup`, décision #270 ; maquette `quiz-buzzer-shell.html`, `#shell-1` et `#shell-2`). **Libellés** (titres des pages existants) : `/dashboard` → Accueil / Tableau de bord ; `/content/themes` → Accueil / Thèmes ; `/content/questions` → Accueil / Questions ; `/content/questions/new` → Accueil / Questions / Nouvelle question ; `/content/questions/:id` → Accueil / Questions / Modifier la question ; `/content/quizzes` → Accueil / Quiz ; `/content/quizzes/new` → Accueil / Quiz / Nouveau quiz ; `/content/quizzes/:id` → Accueil / Quiz / Modifier le quiz ; `/content/sounds` → Accueil / Jingles ; `/games` → Accueil / Parties ; `/games/new` → Accueil / Parties / Nouvelle partie ; `/pilot/lobby` → Accueil / Parties / Lobby ; `/pilot/play` → Accueil / Parties / Pilotage ; `/pilot/results` → Accueil / Parties / Résultats finaux. Le dernier élément est la page courante (`--text-primary`, graisse 500) ; les autres en `--text-muted` ; séparateur « / » (`--text-muted`, opacité 0.4). **Inerte** : texte seul, aucun lien, aucun `href`, rien à cliquer ni à focaliser (comme la maquette). Présent partout où est la topbar (CA-35). Le fil enrichi du design system § 6 (« Pilotage · nom du quiz · Q.8/12 ») n'est pas repris (dette, #270). **Implémenté le 2026-12-13** (`feat(layout): align the top bar with the mockup`, décision #270) : `top-bar.spec.ts`, bloc `the breadcrumb` ; `app.routes.spec.ts`, bloc `the breadcrumb of the top bar` ; vu dans un navigateur (capture de la PR) |
| CA-40 | La topbar reprend l'habillage de la maquette : hauteur minimale, fil d'Ariane à gauche, pastille de connexion à droite, « · » devant l'adresse du serveur | **Ajouté le 2026-12-13** (visuel inerte repris d'office, décision #267 ; « · » : choix d'Olivier aux cartes de la porte 1, décision #270). Topbar de hauteur minimale `var(--topbar-height)` (52 px, comme la maquette dans le cas normal) : si l'adresse du serveur passe à la ligne (valeur brute longue, CA-23, décision #79), la topbar grandit et l'adresse n'est jamais tronquée (décision #83 ; « Revenir à une hauteur minimale », choix d'Olivier à la revue de la PR, 2026-12-13, décision #270) ; fond `--bg-surface`, bordure basse `--border-subtle`, padding 0 24 px, écart 16 px, contenu centré verticalement ; fil d'Ariane en 13 px, écart 8 px, qui prend la largeur libre (`flex: 1`, `min-width: 0`). Pastille : « Connecté · localhost:3000 · hub v1.0.0 · app v0.1.0 » ; le « · » devant l'adresse est en `--text-muted`, comme l'adresse ; le comportement des CA-23 à CA-26, CA-30 et CA-35 est inchangé (l'adresse reste la valeur du CA-23, la version suit le CA-25). Non repris : boutons « Notifications » et « Paramètres », « · 5 buzzers » de `#shell-2` (dettes, #270). **Implémenté le 2026-12-13** (`feat(layout): align the top bar with the mockup`, décision #270) : `top-bar.spec.ts`, blocs `the style of the mockup` (dont la hauteur minimale, lue dans la règle écrite) et `the pill` ; hauteur 52 px mesurée dans un navigateur (capture de la PR) |
| CA-41 | Si la partie la plus récente de la liste « Dernières parties » a le statut `IN_ERROR`, une bannière rouge l'annonce au-dessus des métriques : « Erreur serveur », le nom du quiz (`quiz_name`, #349) et « La dernière partie s'est terminée en erreur. », avec un bouton « Voir les résultats partiels » | **Ajouté le 2026-12-31** (`feat(dashboard): warn that the latest game ended in error`, décision #345 ; choix d'Olivier aux cartes de la porte 1). Lue de la liste REST des parties (CA-1, `GET /api/v1/games?page=1&limit=4`), jamais de la socket ni de `GameStateService` : elle survit à un F5, s'affiche aussi en « Déconnecté », et disparaît d'elle-même quand une partie plus récente existe ou que celle-ci est supprimée, sans bouton de fermeture ni état propre. Absente tant que les parties ne sont pas lues, si elles ne se lisent pas, sans partie, ou si la plus récente n'est pas en erreur (une partie plus ancienne en erreur ne compte pas). Le bouton ouvre `/games/:id/results` par la règle de « Voir » (US-ANG-006 CA-4, `GameView`). Sans maquette (aucune ne montre cet état) : mêmes jetons que la bannière de partie active, en `--semantic-danger`. Non vue dans un navigateur |
| CA-42 | La pastille de la topbar affiche la version de l'application après celle du hub : `· app v0.1.0` | **Ajouté le 2027-01-02** (`feat(layout): show the app version in the top bar`, décision #363 ; libellés « hub » et « app » : choix d'Olivier sur carte). La version est celle de `package.json`, que release-please fait monter (#361), prise à la construction de l'application : aucun appel, rien à attendre. Elle est donc toujours affichée, même quand la version du hub est indisponible (CA-25), dans les trois états de l'indicateur, partout où est la topbar (CA-35), sans `title` ni infobulle. Prouvé par `top-bar.spec.ts` (bloc `the app version`), `app.config.spec.ts` et, contre le vrai hub, `e2e/top-bar-versions.spec.ts` |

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

  // Métriques REST (CA-2 à CA-5, décision #355) : `undefined` pendant l'appel, `null` sur erreur (`—`).
  // « Parties jouées » vient de LatestGames, qui lit déjà GET /api/v1/games.
  protected readonly quizTotal     = toSignal(inject(QuizService).count().pipe(catchError(() => of(null))));
  protected readonly questionTotal = toSignal(this.questionService.count().pipe(catchError(() => of(null))));
  protected readonly playedGames   = signal<number | null | undefined>(undefined);
  // Bannière (CA-6, décisions #91 à #93 et #259) : le nom vient de GET /api/v1/quizzes/:id
  //   (`name`), résolu avec `gs.state().quizId` par `QuizService.getById()`, quand la bannière est affichée ; inconnu (chargement, échec, pas de `quizId`) : `—`.
  //   Le total (`question_ids.length`) vient du même appel : `Question N / total`, N = la question en cours, ou la prochaine à lancer en `OPEN` (#352) ; `—` seul en `PENDING` et tant que le total est inconnu (décisions #96, #260 et #261) ; le statut reste affiché, en libellé français (décision #95).
  // Bouton « Reprendre le pilotage » (CA-8, décision #262) : dans la bannière, `router.navigate([activeGameRoute(gs.status())])`.
  //   La règle de destination vit dans `core/game-state/active-game-route.ts`, partagée avec `noActiveGameGuard`.

  protected onNewGameClick(): void {
    if (this.gs.isPiloting()) {
      // afficher toast
      return;
    }
    this.router.navigate(['/games/new']);
  }

  protected gameDetailRoute(game: Game): string {
    const s = game.status;
    if (s === 'COMPLETED' || s === 'IN_ERROR') return `/games/${game.id}/results`;
    if (s === 'PENDING') return '/pilot/lobby';
    return '/pilot/play';
  }
}
```

### `GameService` — méthode utilisée par ce composant

`getAll(page, limit)`, appelée une fois par `LatestGames` (`GET /api/v1/games?page=1&limit=4`) : la liste « Dernières parties » et le nombre de parties jouées (CA-3).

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

À l'écriture de cette US, le hub n'exposait que les routes `themes`, `questions`, `POST /api/v1/token`, `/ws` et `GET /api/v1/health` (US-020, livrée par la PR #311 du hub ; `/health` n'existe plus et répond `404`). Les routes `games` (US-010) et `quizzes` (US-008) le sont aussi depuis (décisions #201, #259 et #355). `GET /api/v1/health` est actif (CA-25, décision #180).

| Appel | Endpoint | Justification | État |
|---|---|---|---|
| Dernières parties | `GET /api/v1/games?page=1&limit=4` | 4 lignes dans le widget "Dernières parties" | Actif (décision #201) |
| Nombre de quiz | `GET /api/v1/quizzes?page=1&limit=1` → `total` | Métrique dashboard | Actif (décision #355) |
| Nombre de parties jouées | `GET /api/v1/games?page=1&limit=4` → `total`, et le statut de la première partie | Métrique dashboard (CA-3) : aucun appel de plus que « Dernières parties » | Actif (décision #355) |
| Nom du quiz et total de la bannière | `GET /api/v1/quizzes/:id` → `name`, `question_ids.length` | Bannière de partie active (CA-6) : un seul appel pour le nom et le total, avec le `quizId` de `GameStateService.state()` | Actif (décisions #259 et #261) : un appel par `quizId` tant que la bannière est affichée ; nom et total inconnus : `—` (CA-6, décisions #91 à #93, #96 et #260) |
| Nombre de questions | `GET /api/v1/questions?limit=1` → `total` | Métrique dashboard | Actif |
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
| Chargement des 4 dernières parties et affichage (CA-1, CA-13 à CA-16) | Pagination de la liste complète (→ US-ANG-006) |
| Métriques quiz, questions, parties, buzzers (CA-3) | Graphiques ou visualisations avancées (YAGNI) |
| Bannière de partie active avec lien contextuel (nom du quiz : fait, #259 ; total et progression : fait, #261 ; bouton « Reprendre le pilotage » : fait, CA-8, #262) | Détail de la question en cours sur le dashboard |
| Mise à jour temps réel des buzzers via Signals | Abonnement à d'autres messages WebSocket (→ US-ANG-008/009) |
| Indicateur de connexion WebSocket, adresse et version du serveur, version de l'application, sur les pages protégées par `authGuard` (CA-23 à CA-26, CA-30, CA-35 ; versions : CA-25, CA-42) | Health check détaillé (YAGNI) : seule `version` est lue |
| Navigation contextuelle "Nouvelle partie" | Gestion d'erreur REST avec retry automatique (YAGNI) |
| Désactivation visuelle des liens Contenu si partie active | Blocage router (`noActiveGameGuard` — déjà dans US-ANG-001) |
| Sidebar de la maquette : compteurs, groupe Parties (« Nouvelle partie » / « Pilotage »), en-tête, intitulés, icônes (CA-36 à CA-38) | Carte « Partie en cours », pied utilisateur et mode compact de la sidebar (dettes, décision #268) |
| Topbar de la maquette : fil d'Ariane inerte, habillage, « · » devant l'adresse (CA-39, CA-40) | Boutons « Notifications » et « Paramètres », fil enrichi du design system § 6, « · N buzzers » de la pastille (dettes, décision #270) |
| Tests unitaires et d'intégration (couverture ≥ 70 %) | Déploiement / CI-CD |

---

## 🔍 Points de vigilance

### Gestion partielle des erreurs

Pas de `forkJoin` (décision #355) : il annule tout si un appel échoue et n'affiche rien avant le dernier. Chaque appel porte son `catchError(() => of(null))` ; le composant affiche `—` pour une métrique dont la valeur est `null`.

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
| [US-010 — CRUD des parties (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-010-game-crud.md) | Format `GET /api/v1/games` (CA-1, CA-3, CA-13 à CA-16) |
| [US-008 — CRUD des quiz (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-008-quiz-crud.md) | Format `GET /api/v1/quizzes/:id` (CA-24 : `name`, `question_ids` ; nom et total de la bannière, CA-6) |
| [US-020 — Health check (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-020-health-check.md) | Format `GET /api/v1/health` (livrée, PR #311 du hub) ; « Constats reportés » : route hors authentification et hors compteur de requêtes, `version` valant `"unknown"` si `package.json` est illisible |

---

**Dernière mise à jour** : 2027-01-02 (`docs(specs): bring the story statuses up to date`)
**Statut** : Implémentée : CA-1 à CA-42. Prouvée en unitaire ; la disposition, les totaux, les versions de la topbar et la reprise d'une partie `OPEN` le sont aussi contre le vrai hub (`e2e/dashboard-layout.spec.ts`, `dashboard-totals.spec.ts`, `top-bar-versions.spec.ts`, `resume-game.spec.ts`). La bannière de la partie en erreur (CA-41) n'a jamais été vue dans un navigateur (dette).
**Sprint** : 1
