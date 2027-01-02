# Jalon : retrouver ses parties depuis Angular

> **Datation** : relevé d'Angular au HEAD `f573103` (numéros de ligne remis à jour au HEAD `32a8ba3`, tranche 3) (main) et du hub au HEAD `278acbe` (main), le 2026-12-03 (la tranche 4b et la décision #191 sont ajoutées après coup, même jour). Le réel fait foi : re-confronter le code avant chaque tranche.
> Document de cadrage, pas une US : il ne crée, ne retire et ne renumérote aucun CA. Il dit quels CA des US existantes sont nécessaires pour retrouver ses parties, lesquels sont repoussés, et dans quel ordre livrer les tranches. Les réécritures qu'imposent le hub réel et les décisions d'Olivier sont écrites **ici** (section 3), pas dans les US. Modèle de forme : `JALON-premiere-partie-reelle.md`. Le hub n'est pas modifié.

## Objectif

Le maître de jeu, depuis Angular : voit la liste de ses parties (quiz, statut, date, participants), les retrouve dans un widget « Dernières parties » du dashboard, reprend un lobby après un rechargement de la page, supprime une partie active qui le bloque, et retrouve la partie `PENDING` quand une création est refusée par un `409`. Tout le reste est repoussé et classé en dette (`DEBTS.md`, section « Mesurées pendant `docs(specs): frame the second milestone on the Angular side` »).

**Hors jalon** (ne pas rouvrir) : résultats historiques (US-013, US-ANG-006 CA-4, US-ANG-002 CA-14), classement intermédiaire (US-014), sons et jingles (US-016 à 018), renouvellement du jeton (US-021), reprise d'une partie `OPEN` ou `QUESTION_*` par le sync complet (US-019) : le sync est **ignoré** (tranche 4b, décision #191), pas absent ; seul le sync `COMPLETED` est lu, donc US-ANG-010 CA-18 (part `COMPLETED`) entre au jalon ; US-ANG-010 CA-14 à 17, 19, 20 et 21 à 23 restent hors jalon, contenu éditable (US-ANG-003, 004).

## 1. Ce que le hub sert vraiment

Relevé dans le code du hub (lecture seule). La condition de réouverture des dettes 🟠 « `GET /games` répond `405` » est remplie : la liste existe.

| Route | Réponse | Limites |
|---|---|---|
| `GET /api/v1/games?page&limit` (`game-route.ts:56`) | `{ data, page, limit, total, total_pages }` ; par partie `id`, `quiz_id`, `status`, `created_at`, `last_updated_at`, `participants[{ order, name }]` | Tri `created_at` décroissant puis `id` décroissant (`sqlite-game-repository.ts:59`) ; `limit` ≤ 100, défauts `1` et `20` (`common/send-page.ts:7-12`) ; **pas de nom de quiz**, **pas de filtre de statut** ; tous les statuts, `COMPLETED` et `IN_ERROR` compris |
| `GET /api/v1/games/:id` (`game-route.ts:60`) | Les six mêmes champs (`sqlite-game-repository.ts:116-118`) | **Ni question courante, ni chrono, ni scores, ni `buzzer_username`** (réservé à `POST /start`, US-010 CA-68) |
| `DELETE /api/v1/games/:id` (`game-route.ts:73`) | `204` quel que soit le statut (US-010 CA-47) | Sortie d'une partie bloquée ; oublie la question tenue en mémoire par le hub |
| WebSocket | À l'authentification et sur `request_game_state`, `game_state_sync` avec `connected_buzzers` seulement (`ws-route.ts:63-66`, `270-271`) | **Aucun sync complet** : la reprise d'une partie en cours relève d'US-019 (hors jalon). Le hub le livrera aux tranches 3, 4 et 6 de `JALON-partie-reelle-fiable.md` (hub) ; Angular le lit par la tranche 4b (#191) |

Autres faits utiles :
- Les statuts `QUESTION_*` et `COMPLETED` sont persistés (`default-game-pilot.ts:41,46,58,94,121,185`) : le statut REST est fiable.
- Le hub n'a pas de `DELETE /quizzes/:id` (`quiz-route.ts:21,30,35`) : un quiz « supprimé » est inatteignable. Seul un quiz hors des 100 plus récents manque à l'index `GET /quizzes?limit=100` (`quiz.service.ts:24`).
- **Hypothèse (déduite, non lue dans le code du hub)** : la partie active est toujours `data[0]` de `GET /games?page=1&limit=1`. Raison : une création est refusée tant qu'une partie est active (US-010 CA-7, `insertIfNoActiveGame` en une transaction), donc toute partie active est la plus récente. À verrouiller par un test dans la tranche 2.

## 2. Ce que la reprise peut rendre, statut par statut

Reprise = rouvrir le pilotage d'une partie à partir de la seule lecture REST, ou d'un sync complet du hub (ignoré pour une partie active, tranche 4b, #191). Limites mesurées dans le code d'Angular :

| Statut REST | Ce que la lecture donne | Reprise dans le jalon |
|---|---|---|
| `PENDING` | `id`, `quiz_id`, participants : tout ce que le lobby lit (`initFromGame` pose déjà ces champs, `game-state.service.ts:348-360` ; les buzzers viennent du sync après `auth_success`) | **Oui : lobby complet** (« Voir », démarrage, annulation) |
| `OPEN` | Rien de plus. Le pilotage serait jouable (« Déclencher la question », `play.html:6`) mais sans `buzzer_username` : `connectedParticipants` vide (`game-state.service.ts:157-160`), statuts SPEED `—` (`player-list.ts:46`), compteur MCQ `N / 0`, scores à 0 jusqu'à la prochaine correction (`withScoresOf`) | **Non** (décision #182) : seule la suppression. Un sync complet du hub ne la reprend pas non plus : il est ignoré (tranche 4b, #191). Les motifs ci-contre valent pour la lecture REST ; un sync du hub porte `buzzer_username` et `cumulative_score` (US-019 CA-14), la décision est conservée telle quelle |
| `QUESTION_TITLE`, `QUESTION_OPEN`, `QUESTION_BUZZED`, `QUESTION_CLOSED` | Rien : ni titre, ni choix, ni chrono, ni réponses, ni buzzer courant, ni `questionType` ; `play.html:9` n'affiche aucune commande sans `questionType`, le hub ne rejoue rien | **Non** : seule la suppression ; un sync complet est ignoré (tranche 4b, #191) |
| `COMPLETED` | Pas de classement en REST (`finalRanking` ne vient que de `game_completed` ou d'un sync `COMPLETED`, tranche 4b, #191) | **Non** : ligne en lecture seule (décision #185) ; l'hydratation REST ne pose jamais `COMPLETED` (un sync du hub le peut, avec son classement, #191) |
| `IN_ERROR` | Le hub ne l'émet jamais (`DEBTS.md`) | **Non** : ligne en lecture seule |

## 3. Tableau par US

Décisions d'Olivier du 2026-12-03 : #182 à #188, puis #191 (tranche 4b). Constats reportés d'office : #189, #190 et #192. Détail et contreparties : `docs/decisions/DECISIONS.md`.

| US | CA nécessaires | CA repoussés | Raison | Condition de réouverture |
|---|---|---|---|---|
| **006** liste | 1 à 3 ; 5 ; 7 (réécrit) ; 8 ; 9 ; 10 à 12 (choix de l'agent, à challenger) ; 26 (réécrit) | 4 ; 6 | 4 : pas de `/games/:id/results`, pas de classement en REST (#185). 6 : pas de reprise de `OPEN` ni `QUESTION_*` (#182). 10 à 12 : le jalon précédent les avait repoussés parce que le bouton existait au dashboard (#98) ; ils sont gardés parce que la page `/games` serait sinon sans accès à la création, et leur logique est celle de `NewGameOpener` | 4 : le hub livre US-013 (`GET /games/:id/results`). 6 : le hub émet un sync complet (US-019). 10 à 12 : à la demande d'Olivier |
| **002** dashboard | 1 et 13 (réécrits : widget affiché, quatre parties, nom du quiz, statut, date) ; 16 ; part « liste » de 4 et 5 | 14 ; 15 ; part « Parties jouées » de 3 à 5 | 14 : comme 006 CA-4. 15 : comme 006 CA-6. « Parties jouées » : `total` compte tous les statuts, pas les parties jouées (point hors jalon) | 14 : US-013. 15 : US-019. « Parties jouées » : une définition de « jouée » fixée par Olivier |
| **001** init | 17 (réécrit) ; 18 (réécrit : `PENDING` seulement) ; 19 ; 20 (réécrit, tranche 4b) | | 17 : détection au démarrage par REST, avant les guards (#183) | |
| **010** robustesse | 18, part `COMPLETED` (tranche 4b) ; la navigation par l'`effect` de `Play` est déjà couverte (`play.ts:86-88`) | 14 à 17 ; 19 ; 20 ; 21 à 23 | Détecter une partie disparue pendant une coupure demande une relecture REST à la reconnexion et une règle d'écrasement de l'état local : reste la dette #142 (#187). CA-17 : sync actif ignoré (#191), formule à relire avec `remaining_seconds` | Le hub émet un sync complet (US-019) et la reprise d'une partie active est décidée |

## 4. Réécritures nécessaires (le jalon les écrit, les US restent intactes)

| CA | Ce que le jalon applique |
|---|---|
| 001 CA-17 (et le flux « `syncInitial()` ») | **Décision #183** : la détection se fait **au démarrage**, dans l'initializer (`provideAppInitializer`, `app.config.ts`) après l'obtention du token et avant les guards, par `GET /api/v1/games?page=1&limit=1` ; la première ligne dont le statut n'est ni `COMPLETED` ni `IN_ERROR` est la partie active (hypothèse du § 1). Remplace le « filtre côté serveur » (inexistant) et le « après `auth_success` WebSocket » (l'initializer n'attend pas la socket, les guards passeraient avant). Un échec de l'appel est ignoré. |
| 001 CA-18 | Si la partie active est `PENDING` : `GameStateService` reçoit son id, son quiz et ses participants à 0 point (`initFromGame`). Pour tout autre statut actif : l'état reste initial (#182), la partie reste visible dans la liste (suppression). |
| 001 CA-19 | Inchangé : sans partie active, l'état reste initial. |
| 001 CA-20 (**décision #191**) | Un sync complet est traité ainsi : `PENDING` appliqué comme aujourd'hui ; partie active non `PENDING` (`OPEN`, `QUESTION_*`) : champs de partie ignorés, `connected_buzzers` remplacé (CA-31, CA-33 inchangés) ; `COMPLETED` valide : statut et `finalRanking` (`ranking` du sync) posés dans le même `state.update`, `nextQuestionRequested` à faux ; `COMPLETED` sans `ranking` ou mal typé : rejeté en entier (#42, #192). `startedAt` et `timeLimit` ne sont plus remplacés pour un sync actif non `PENDING`. `remaining_seconds` n'est ni validé ni stocké. |
| 010 CA-18, part `COMPLETED` (**décision #191**) | Le sync `COMPLETED` pose `COMPLETED` et le classement ; `Play` monté navigue par son `effect` (`play.ts:86-88`). `completedGameGuard` attend le premier `game_state_sync` reçu (partiel ou complet), 10 s au plus (#192), avant de décider pour `/pilot/results` : un F5 sur les résultats les rouvre. Aucune navigation globale à tout sync `COMPLETED`. |
| 006 CA-5 (tranche 3) ; 002 CA-16 (tranche 7, même règle, autre écran) | « Voir » sur une partie `PENDING` hydrate `GameStateService` puis navigue vers `/pilot/lobby` (sans hydratation, `activeGameGuard` renverrait `/dashboard`, `active-game.guard.ts:5-6`). Livré par la tranche 3 (#196) pour 006 CA-5, par la tranche 7 (#201) pour 002 CA-16. |
| 006 CA-7 | **Décision #184** : « Supprimer » est visible sur toute partie active (`PENDING`, `OPEN`, `QUESTION_*`), jamais sur `COMPLETED`. **Réécrit par la décision #330 (2026-12-24)** : visible aussi sur `IN_ERROR`. |
| 006 CA-8 et CA-9 | Dialogue de confirmation destructif comme #165, avec le nom du quiz (CA-8) ; après `204` : liste rechargée (page courante) et toast « Partie supprimée » en `success` (CA-9), sans retour au dashboard. |
| 006 CA-26 | **Décision #182** : le toast « Une partie est déjà en cours » porte le lien « Reprendre la partie » seulement si la partie active, relue par `GET /games?page=1&limit=1`, est `PENDING` ; il mène au lobby après hydratation. Sinon (autre statut, appel en échec, plus de partie active) : toast sans lien, comme aujourd'hui (`game-create.ts:91-93`). |
| 006 CA-2 | Index `quiz_id` vers nom par `GET /quizzes?limit=100` (`QuizService.list`) ; nom absent : le `quiz_id` est affiché (#189). **Remplacé par #349** : `quiz_name` de `GET /games`. |
| 002 CA-13 | Le widget « Dernières parties » est affiché avec les quatre dernières parties (`limit=4`) ; il remplace « vide sans message, sans appel » de #68, périmé. Livré par la tranche 7 (#201) : `features/dashboard/latest-games.*` (aucune occurrence de « Dernières » dans `src/` avant elle). |

## 5. Pièges de code relevés (pour les tranches)

- **`GameCancellation.run`** appelle toujours `reset()` puis navigue vers le dashboard (`core/games/game-cancellation.ts:29-31`) : le réutiliser tel quel pour supprimer depuis la liste effacerait l'état de pilotage d'une autre partie et quitterait la liste. La suppression de la liste appelle `GameService.delete` et ne touche à `GameStateService` (`reset()`) que si l'id supprimé est celui de la partie en mémoire (choix de l'agent, à challenger).
- **`completedGameGuard`** attend le premier sync puis ne regarde que le statut (`completed-game.guard.ts:11-16`) : un `COMPLETED` posé sans classement ouvrirait `/pilot/results` avec un podium vide (`game-results.ts:22`). L'hydratation REST ne produit jamais `COMPLETED` ; un sync du hub le peut (tranche 4b : statut et `finalRanking` posés ensemble).
- **`initFromGame`** fige `PENDING` et ne remet pas à zéro l'état de question (`game-state.service.ts:348-360`) : il convient parce que la reprise ne vaut que pour `PENDING` ; ne pas l'utiliser pour un autre statut.
- **`ToastService`** : `ToastNotification` porte une `action` optionnelle `{ label, run }` (tranche 6a, décision #199, implémentée ; appelée par la tranche 6b, décision #200) ; un clic exécute `run` puis ferme le toast ; la navigation et l'hydratation restent chez l'appelant (tranche 6b).
- **`quizId!` de `features/pilot/play.ts:41`** : `Play` plante si l'état est vide ; toute hydratation pose `quizId`.
- **Initializer sans délai maximal** : levé par la tranche 5 (décision #198) : l'appel du démarrage a un délai de 10 s, comme `POST /token` ; un dépassement vaut un échec, ignoré (état initial).
- **La détection n'a pas de signal propre pour `OPEN` et `QUESTION_*`** : l'état reste initial (#182), donc « Nouvelle partie » et les liens de Contenu restent ouverts et le `409` subsiste. Choix de l'agent, à challenger.
- **`/games` sans garde** (#186) : comme `games/new` (`app.routes.ts:31`), hors du groupe `content` verrouillé par `noActiveGameGuard`.
- **Sidebar** : les liens sont écrits en dur (`sidebar.ts:23-26`) ; poser la route `/games` n'ajoute pas le lien « Toutes les parties ».

- **Le guard est décidé avant le premier sync** : l'initializer n'attend pas la socket (`provideAppInitializer` de `app.config.ts` : `connect()` n'est pas attendu) et `completedGameGuard` est synchrone ; un F5 sur `/pilot/results` retombe au dashboard avant l'arrivée du sync. La tranche 4b le rend asynchrone (#191).
- **Le sync `COMPLETED` est renvoyé à chaque authentification, sans limite de durée**, tant qu'aucune nouvelle partie n'existe (hub #161) : pas de navigation à tout sync `COMPLETED`. Après « Abandonner » puis `reset()`, un sync repose une ancienne partie terminée (#192).
- **Statut et classement dans le même `state.update`**, `finalRanking` remplacé et jamais conservé (`dispatch` ne le touche pas, `game-state.service.ts:214-237`), `nextQuestionRequested` à faux comme `complete()` (`game-state.service.ts:318`) : sinon un `INVALID_STATE` tardif ramène `COMPLETED` à `QUESTION_CLOSED` (`game-state.service.ts:322-324`, #175).
- **`connected_buzzers` d'un sync actif ignoré reste remplacé** : sinon `buzzersKnown()` reste faux après un rechargement (`dashboard.ts:47`) et la réponse à `request_game_state` ne resynchronise plus les buzzers (CA-31, CA-33, #140).
- **ESLint `complexity: 8` (#128)** : `isFullSync` est déjà à 8 (`game-state.service.ts:424 et suivantes`) ; valider `ranking` oblige à extraire.
- **Specs qui amorçaient l'état par `fullSync({ status })`** : migrées par la tranche 4b (#195) vers `gameAt` (`game-state.test-helpers.ts`), qui suit le cycle d'une partie ; `fullSync()` est `PENDING` par défaut. Les lignes du relevé d'origine ont bougé après #122 (`app.routes.spec.ts` : 141, 153, 201, 299, 308, 451, 591 ; `no-active-game.guard.spec.ts:27` manquait à la liste).

## 6. Tranches ordonnées

Une ligne par tranche, une PR chacune. Titres indicatifs (choix de l'agent). « Smoke » : `oui` = bloc PowerShell lancé par Olivier.

| # | Titre de commit | Type | CA visés | Smoke | Dépend de |
|---|---|---|---|---|---|
| 0 | `docs(specs): frame the second milestone on the Angular side` | docs | ce document, #182 à #190 | non | (cette PR) |
| 1 | `feat(games): list the games with their quiz, status and date` | feat | 006 CA-1 à 3, 10 à 12 ; `GameService.getAll`, index des quiz, route `/games`, lien « Toutes les parties », libellés de statut, pagination minimale, message d'erreur (#188) | oui : première lecture réelle d'un endpoint paginé ; les écarts entre spec et hub ne se voient qu'au vrai hub | 0 |
| 2 | `chore(games): read a game and the latest game from the hub` | chore | `GameService.getById` et lecture de `data[0]` (dormants) ; test qui verrouille l'hypothèse « la partie active est `data[0]` » | non | 0 |
| 3 | `feat(games): resume a pending game from the list` | feat | 006 CA-5 ; hydratation `PENDING` ; erreur de lecture (H9) | oui : lobby retrouvé sur le vrai hub, buzzers resynchronisés | 1, 2 |
| 4 | `feat(games): delete an active game from the list` | feat | 006 CA-7 (réécrit), 8, 9 | oui : suppression d'une partie `OPEN` ou en question depuis la liste, jamais jouée ainsi ; vérifier l'état du hub (mémoire du pilote) et qu'une autre partie en mémoire n'est pas touchée | 1 |
| 4b | `chore(game-state): reopen the final ranking from a full game_state_sync and ignore an active game` | chore | 001 CA-20 (réécrit) ; 010 CA-18 (part `COMPLETED`) ; 008 CA-41, part `/pilot/results` (guard qui attend le premier sync) ; 001 CA-30, 31 et 33 inchangés | non : aucun hub réel n'envoie encore le sync complet ; l'observation réelle revient aux smokes hub des tranches 4 et 6 | 0 |
| 5 | `feat(game-state): find the pending game when the application starts` | feat | 001 CA-17 à 19 ; initializer ; délai maximal de 10 s (livré, décision #198) | oui : rechargement de la page en plein lobby, sur le vrai hub | 2, 3 |
| 6a | `chore(toast): let a toast carry an action` | chore | capacité de toast avec lien (livré, décision #199) | non | 0 |
| 6b | `feat(games): resume the pending game after a refused creation` | feat | 006 CA-26 (réécrit, lobby seulement ; livré, décision #200 ; vu au smoke le 2026-12-05 sur `2da9d88` avec une partie `PENDING` puis `OPEN` : bouton lisible, lobby, double clic, toast sans bouton et disparu seul pour `OPEN` ; non vu : `COMPLETED`, lecture en échec, plus de partie active, garde « ne rien écraser », « Créer » bloqué, délai de 10 s ; hub local sur une branche de session, pas `main`) | oui, groupé avec la tranche 5 si possible (un seul passage) | 2, 3, 6a |
| 7 | `feat(dashboard): show the latest games` | feat | 002 CA-1, 13, 16 et part « liste » de 4 et 5 (livré, décision #201 ; `features/dashboard/latest-games.*` ; smoke à lancer par Olivier : rendu jamais vu) | oui : rendu jamais vu | 1, 3 |

Remarques :
- Ordre proposé : 1, 2, 3, 4, 4b, 5, 6a, 6b, 7. Ordre global avec le hub (#191) : tranche 4b d'abord, puis les tranches hub 2, 3, 4, 6, 5 (`JALON-partie-reelle-fiable.md`), puis 7 à 10 ; le firmware ne change pas. Le smoke de la tranche 5 du hub ajoute « buzzer réel coupé puis reconnecté en pleine partie ».
- Type `chore` de la tranche 4b : code dormant tant que le hub n'émet aucun sync complet (`ws-route.ts:63-66`, `270-271` au hub `278acbe`) ; titre à re-contrôler à la session de code. La tranche 4 ne dépend que de 1 (elle peut passer avant 2 et 3).
- Pas de tranche pour 010 CA-20 (#187) ni de tranche de test de parcours complet : les trois smokes réels (3, 4, 5) couvrent les parcours de reprise.
- Une tranche livre un état dormant en `chore` ; un `feat` n'atteint la production qu'avec son écran.
- Les CA repoussés sont inscrits dans `DEBTS.md` avec leur condition de réouverture ; aucun CA n'est supprimé ni renuméroté.

## 7. Hors jalon repéré en chemin (non traité)

- **US-ANG-002 CA-3, « Parties jouées »** : `total` de la réponse compte aussi `PENDING`, `OPEN` et `IN_ERROR` ; « jouées » définie le 2027-01-02 : finies, erreurs comprises (#355).
- **Nom du quiz de la bannière** (US-ANG-002 CA-6, `dashboard.html:9` affiche `—`) : `GET /quizzes/:id` rend `name` mais `QuizDetail` ne l'expose pas (`quiz.service.ts:14-16`).
- **US-ANG-008 CA-45 et CA-46** (détail par question de `/pilot/results`) : cadrés après coup par la décision #256, hors de ce jalon ; ils ne dépendent que des messages reçus en direct, pas de l'historique (`/games/:id/results`, CA-43), qui reste repoussé (US-013 du hub).
- **US-ANG-006 CA-16** (aperçu du quiz) : repoussé par #148, inchangé.
- **Statuts d'US périmés non corrigés ici** : US-ANG-001 CA-20 (réécrit par #191, § 4) ; US-006 (« non implémentée »), US-010 (« socle sans écran ») ; US-002 corrigée par la tranche 7 (#201) sauf la part « Parties jouées » de 002 CA-4 et CA-5. Liste dans la PR.
