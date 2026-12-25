# Jalon : première partie réelle côté Angular

> **Datation** : relevé d'Angular au HEAD `c49ccb8` (main) et du hub au HEAD `d8ba8f4` (main), le 2026-11-30. Le réel fait foi : re-confronter le code avant chaque tranche.
> **Mise à jour du 2026-12-03** : le hub sert désormais `GET /api/v1/games` ; les mentions « `GET /games` répond `405` » (§ Objectif « Hub », § 1 lignes 006 et 001, § 4 points 1 et 5) sont périmées pour la liste. Les CA de liste sont rouverts par [`JALON-parties.md`](JALON-parties.md). Le reste de ce document est inchangé.
> Document de cadrage, pas une US : il ne crée, ne retire et ne renumérote aucun CA. Il dit quels CA des US existantes sont strictement nécessaires pour jouer une première partie réelle de bout en bout, lesquels sont repoussés, et dans quel ordre livrer les tranches. Les réécritures qu'impose le hub réel sont écrites **ici** (section 2), pas dans les US. Modèle de forme : `JALON-premiere-partie-jouable.md` du hub.

## Objectif

Le maître de jeu, depuis Angular : choisit un quiz existant, crée une partie avec ses participants, voit les buzzers se connecter dans le lobby, démarre la partie, pilote des questions MCQ et SPEED jusqu'à la dernière, et lit le classement final diffusé par le message `game_completed`. Le contenu (thème, dix questions, quiz) est créé par un script PowerShell : le jalon ne livre ni formulaire de question ni composeur de quiz.

**Hors périmètre, classé en dette** (`DEBTS.md`, section « Mesurées pendant `docs(specs): frame the first real game on the Angular side` ») : liste des parties, résultats historiques `/games/:id/results`, classement intermédiaire à la demande, sons et jingles, reprise après rechargement de page.

## État de départ

- **Angular** : `GameStateService` (`core/game-state/game-state.service.ts`) porte `state`, `status`, `isActive`, `isPiloting`, `connectedBuzzers`, `buzzersKnown`, `requestSync`. Il n'a ni `initFromGame()`, ni `reset()`, ni traitement des messages de question ni des messages `error` ; `OutboundMessage` ne contient que `request_game_state`. `noActiveGameGuard` existe, `activeGameGuard` non. Aucun `GameService`, `QuizService`, `StatusBadge`, `Paginator`. `app.routes.ts` n'a aucune route `games/*` ni `pilot/*`. `ConfirmationService` et `ToastService` existent.
- **Hub** : `POST /games`, `GET /games/:id`, `POST /games/:id/start`, `GET /quizzes` et `GET /quizzes/:id`, `GET /questions/:id` ; messages de pilotage jusqu'à `game_completed`. `GET /games` répond `405`, `DELETE /games/:id` n'existe pas, aucun `game_state_sync` complet n'est émis, `connected_buzzers` part en objets `{ username }`.

## 1. Tableau par US

Les six CA repoussés par lecture stricte du jalon (006 CA-14 et CA-16, 007 CA-2, CA-4 et CA-12, 010 CA-29) sont validés par Olivier le 2026-11-30 (décision #148).

| US | CA nécessaires | CA repoussés | Raison | Condition de réouverture |
|---|---|---|---|---|
| **006** création | 13, 15, 17 (réécrit), 18 à 25, 26 (réécrit), 27, 28 | 1 à 9 (liste), 10 à 12 (en-tête de la liste), 14, 16 | `GET /games` répond `405`. L'équivalent de 10 à 12 existe déjà sur le dashboard (décision #98). 14 : une création pendant une partie active est refusée par le hub (`409`, CA-26). 16 : l'aperçu n'est pas requis pour jouer. | Hub : `GET /games` livré. 14 et 16 (validés par Olivier) : à la demande d'Olivier. |
| **007** lobby | 1, 3, 5 à 11, 13 à 15, 18 à 20, 22 ; 16, 17 et 21 réécrits ; 23 en partie | 2, 4, 12, 24 | 24 : le hub n'émet aucun `game_state_sync` à l'ouverture. 2 : la navigation vers `/pilot/play` est faite par la réponse de `/start` et par les guards. 4 et 12 : affichage seul. | 24 : hub émet un sync complet (US-019 CA-11). 2, 4, 12 (validés par Olivier) : à sa demande ; 4 se rouvre avec `QuizService` de la tranche 3. |
| **008** pilotage | 1, 2, 4 (`PlayerList` seul), 5, 8 à 10, 11 (réécrit), 12 à 20, 21 (réécrit), 22 (réécrit), 6 (réécrit), 23 à 30, 32 à 34, 41 (part `/pilot/results`), 42 (réécrit), 44 (réécrit), 47 | 3, 4 (part `SoundPanel`), 7, 31, 35 à 40, 41 (part historique), 43, 45, 46, 48 à 50 | Classement à la demande, sons, `IN_ERROR`, résultats REST et reprise : hors jalon. 31 : le hub n'émet jamais `timer_end` en `QUESTION_BUZZED`. 45 et 46 : le détail par question était en dette (décision #136) ; cadré ensuite par la décision #256 (2026-12-12), qui remplace #136 sur ce point. | Voir `DEBTS.md`. |
| **001** init | 20 et 27 à 33 déjà livrés ; 30 attend le fix hub | 17 à 19 | `GET /games` répond `405` ; la reprise après rechargement est hors jalon. | Hub : `GET /games` livré. |
| **010** robustesse | 27 (`activeGameGuard`) ; 28 déjà livré | 14 à 26, 29 (validé par Olivier), 31 à 33 | Sync complet inobservable ; `IN_ERROR` inatteignable ; recalcul du chrono inutile (décision #141). Les scénarios mockés 31 à 33 relèvent de la méthode TDD, pas d'une tranche. | Voir `DEBTS.md`. |

## 2. Réécritures nécessaires (le jalon les écrit, les US restent intactes)

| CA | Ce que le jalon applique |
|---|---|
| 006 CA-17 | Message « Aucun quiz disponible » **sans lien** : la route `/content/quizzes/new` n'existe pas (contenu par script). |
| 006 CA-25 | `initFromGame()` pose `PENDING`, le quiz, les participants à 0 point ; navigation vers `/pilot/lobby`, route livrée par la tranche 2 (NG04002 d'ici là, précédent #99). |
| 006 CA-26 | Toast « Une partie est déjà en cours » **sans lien** « Reprendre la partie » : le hub ne rend pas l'id de la partie active. |
| 006 CA-27 et 28 | `400`, `422` et `404 NOT_FOUND` ne sont couverts par aucun CA : comportement non spécifié (voir section 4). |
| 007 CA-16 et 17 (et 24) | La réponse `200` de `POST /start` pose `OPEN` localement et range le `buzzer_username` de chaque participant ; la navigation vers `/pilot/play` suit cette réponse, pas un `game_state_sync` (décision #130). |
| 007 CA-14 et 15 | Si les buzzers connectés sont moins nombreux que les participants, un `ConfirmDialog` demande confirmation avant l'appel (décision #143). Sinon le démarrage est immédiat. |
| 007 CA-21 | Après `204`, `reset()`, toast « Partie annulée », puis retour au dashboard, même destination que l'abandon (décision #146). `/games` n'était pas visé, la liste étant repoussée ; elle existe depuis et le dashboard est confirmé (décision #288). |
| 007 périmètre | « Annulation depuis l'écran de pilotage » (exclu) est levé : un bouton « Abandonner la partie » existe dans `/pilot/play` (décision #137). |
| 008 CA-5 et 21 | Au clic sur `trigger_next_question`, passage local à `OPEN` ; retour à `QUESTION_CLOSED` si `error INVALID_STATE` revient (décision #135). |
| 008 CA-6 et 22 (et 010 CA-18) | La fin vient de `game_completed { ranking }` : `COMPLETED` est posé localement, navigation vers `/pilot/results` (décision #136). |
| 008 CA-11 (et 25, 30, 49) | Chrono sur horloge locale monotone, démarré à la réception du message avec `time_limit` ; `started_at` ignoré ; resynchronisation au seul `buzz_unlocked` (`remaining_seconds`) ; aucun `timer_tick` (décision #141). *Depuis le 2026-12-25 (#332), le hub envoie `timer_tick` et le chrono s'y recale (US-ANG-008 CA-89).* |
| 008 CA-13 et 14 (tableau l.265-266) | `allAnswered` vient du seul message `all_answered` ; le compteur est `N / M`, M = participants assignés et connectés, recalculé à chaque `buzzer_connected` et `buzzer_disconnected` (décision #140). |
| 008 CA-17 | Tout `error` du hub : toast adapté au code (`ANSWERS_PENDING`, `INVALID_STATE`) et bouton cliqué réactivé (décision #139). Le « bouton reste désactivé » de CA-17 n'est pas appliqué. |
| 008 CA-26 à 29 | La bonne réponse de la SPEED est affichée au maître : `GET /quizzes/:id` à l'entrée en jeu (`question_ids`), `GET /questions/:id` en arrière-plan à chaque `question_open` SPEED (décision #138). |
| 008 CA-30 | Si l'invalidation clôt la question, `question_result_summary` arrive sans `buzz_unlocked` : `QUESTION_BUZZED` mène directement à `QUESTION_CLOSED`. |
| 008 CA-42 et 44 | Données de la fin de partie : le classement de `game_completed`. Podium = participants de rang ≤ 3, médaille selon `rank` (décision #144). |
| ARCHITECTURE `RankingEntry` | Pas de `participant_order` : le hub n'en envoie pas (`games/ranking.ts`). Les scores se rapprochent par `participant_name`. |
| US-ANG-001 CA-30 | Attend le fix hub `connected_buzzers` (décision #131). |

### Précisions posées par la tranche 2 (`feat(lobby): see the connected buzzers and start the game`)

Trous du CDC hors partie jouée, comblés par le comportement le plus simple, sans choix d'Olivier (détail : `docs/decisions/DECISIONS.md`).

| Sujet | Ce que la tranche applique |
|---|---|
| 007 CA-18 et CA-22 (décision #152) | Toute erreur de `/start` ou de `DELETE` (réseau, `5xx`, `422`, `404`) : toast générique, état inchangé, pas de navigation, boutons réactivés. |
| 007 CA-7, CA-20 et toasts (décision #153) | Sous-titre au singulier pour 0 et 1 ; « Supprimer la partie en attente ? » en titre du dialogue ; « Partie annulée » en `success`, les erreurs en `error`, 4 s ; les deux boutons désactivés pendant un appel et après un démarrage réussi. |
| 007 CA-9 et décompte (décision #154) | Le `buzzer_connected` de l'admin pour sa propre connexion n'est pas filtré : il n'entre dans la liste que le temps d'un aller-retour, jusqu'au sync de réponse. |

## 3. Décisions du jalon

Détail, variantes écartées et contreparties : `docs/decisions/DECISIONS.md`. Les décisions #130 à #133 sont celles d'Olivier du 2026-11-29, #134 à #144 et #146 à #148 du 2026-11-30 (toutes sur la recommandation de l'agent), #145 reporte des constats d'office.

| # | Décision |
|---|---|
| #130 | Angular déduit l'état de partie des réponses REST et des messages WebSocket, sans modifier le hub |
| #131 | `connected_buzzers` en objets est corrigé côté hub (le CDC fait foi), avant la tranche du lobby |
| #132 | `DELETE /games/:id` est livré côté hub avant la première tranche Angular |
| #133 | Le contenu est créé par un script PowerShell ; Angular liste et choisit un quiz, sans formulaire de question ni composeur |
| #134 | Périmètre « strict » : création, lobby, pilotage MCQ et SPEED, classement final par `game_completed` |
| #135 | Passage local à `OPEN` à l'envoi de `trigger_next_question` (hub sans accusé) |
| #136 | Écran final : podium et classement de `game_completed` ; détail par question en dette (remplacée sur ce point par #256) |
| #137 | « Abandonner la partie » dans `/pilot/play` (`ConfirmDialog`, `DELETE`, `reset()`, retour au dashboard), livré juste après le MCQ (#147) |
| #138 | Réponse attendue d'une SPEED affichée au maître, chargée en arrière-plan |
| #139 | Tout `error` du hub : toast adapté et bouton cliqué réactivé |
| #140 | `allAnswered` par le seul `all_answered` ; total = participants assignés et connectés |
| #141 | Chrono sur horloge locale monotone, `started_at` ignoré, resynchronisation au seul `buzz_unlocked` |
| #142 | Coupure WebSocket pendant la partie : rien dans le jalon, constat en dette |
| #143 | `ConfirmDialog` au démarrage seulement si buzzers connectés < participants |
| #144 | Podium : participants de rang ≤ 3, médaille selon `rank` |
| #145 | Constats du hub reportés d'office (section 4) |
| #146 | Annulation du lobby : retour au dashboard avec le toast « Partie annulée » |
| #147 | Ordre des tranches : « abandon » juste après le MCQ, avant le SPEED |
| #148 | Les six CA repoussés par lecture stricte sont validés |

## 4. Constats du hub inscrits tels quels (décision #145)

1. `GET /api/v1/games` répond `405`, `Allow: POST` : les CA de liste restent ⛔.
2. `connected_buzzers` part en objets `{ "username": … }` (`ws-route.ts:63`) : Angular rejette le sync entier (`game-state.service.ts:167`), `buzzersKnown()` reste faux.
3. Aucun `game_state_sync` après `/start` : seule la réponse REST porte l'association participant ↔ buzzer (`buzzer_username`). `GameState.participants` n'a pas ce champ.
4. Le hub envoie `buzzer_connected` à l'admin pour sa propre connexion (`ws-route.ts:308`) : son username entre dans `connectedBuzzers` jusqu'au prochain sync.
5. `409 ACTIVE_GAME_EXISTS` sans id : pas de « Reprendre la partie ». Après un rechargement, Angular ignore la partie active.
6. `GET /quizzes/:id` ne rend que `question_ids` ; `question_summary` n'est que dans la liste (`limit` ≤ 100, tri `created_at` décroissant).
7. Noms de participants : hub sensible à la casse, blancs seuls acceptés, longueur en points de code ; Angular insensible à la casse (plus strict) ; la spec ne dit pas si la valeur envoyée est `trim()`ée.
8. `question_index` part de 0 ; le total vient de `question_ids.length` (#92).
9. `timer_end` SPEED en `QUESTION_OPEN` est suivi aussitôt de `question_result_summary` ; jamais de `timer_end` en `QUESTION_BUZZED`.
10. `trigger_intermediate_ranking` est ignoré en silence par le hub ; `IN_ERROR` est inatteignable ; une exception du pilote ferme la socket admin en `1011`.
11. Création et démarrage : `400 VALIDATION_ERROR`, `422 INVALID_TRANSITION`, `404 NOT_FOUND` ne sont couverts par aucun CA Angular.
12. `DELETE /games/:id` accepte tout statut (US-010 CA-47) mais n'existe pas encore.
13. Dashboard : « Reprendre le pilotage » (CA-8, #94) et le nom du quiz (#91, #92) se rouvrent avec les routes `/pilot/*` et `QuizService`.

### Précisions posées par la tranche 3 (`feat(pilot): play an MCQ question from its title to its correction`)

Trous du CDC hors partie jouée, comblés par le comportement le plus simple, sans choix d'Olivier (détail : `docs/decisions/DECISIONS.md`).

| Sujet | Ce que la tranche applique |
|---|---|
| 008 CA-17 (décision #156) | Un texte par code connu, un texte générique sinon ; bouton réactivé. |
| 008 CA-8 et CA-9 (décision #157) | `Question N / total`, `—` si `GET /quizzes/:id` échoue. |
| 008 CA-20 (décision #158) | Scores dans `PlayerList` ; colonne droite non livrée. |
| 008 CA-11 (décision #159) | Chrono en `QUESTION_OPEN` seulement, horloge monotone. |
| 008 CA-18 (décision #160) | Résumé SPEED ignoré ; écran figé jusqu'aux tranches 5 et 6. |
| 008 CA-13 et CA-14 (décision #162) | M calculé depuis `buzzer_username` et les buzzers connectés. |
| 008 CA-1 (décision #163) | `PENDING` sur `/pilot/play` : écran sans bouton de commande (le bouton « Abandonner la partie » y est, décision #165). |

### Précisions posées par la tranche 4 (`feat(pilot): abandon a game in progress`)

Trous du CDC hors partie jouée, comblés par le comportement le plus simple, sans choix d'Olivier (détail : `docs/decisions/DECISIONS.md`).

| Sujet | Ce que la tranche applique |
|---|---|
| #137 et 007 CA-19 à CA-22 (décision #165) | Bouton dans tous les statuts ; dialogue « Abandonner la partie en cours ? » (destructif, « Abandonner » / « Poursuivre la partie ») ; `204` : `reset()`, toast « Partie annulée », dashboard ; tout échec du `DELETE`, `404` compris : toast « La partie n'a pas pu être annulée », rien ne change ; bouton désactivé pendant l'appel. |
| Règle commune (décision #166) | `GameCancellation` sert le lobby et le pilotage. |

### Précisions posées par la tranche 5 (`feat(pilot): play a SPEED question from the buzz to the decision`)

Trous du CDC comblés par le comportement le plus simple (détail : `docs/decisions/DECISIONS.md`). La première ligne est observable pendant une partie jouée : lecture de CA-27 et CA-30, choix d'Olivier du 2026-12-01 ; les autres sont sans choix d'Olivier.

| Sujet | Ce que la tranche applique |
|---|---|
| 008 CA-27 et CA-30 (décision #167) | « Prêt » en `QUESTION_OPEN`, « Buzzé » / « Bloqué » en `QUESTION_BUZZED` ; un joueur invalidé reste « Bloqué » ; un joueur sans buzzer assigné et connecté n'a que `—` ; aucun libellé hors d'une SPEED en jeu. |
| 008 CA-23 à CA-34 (décisions #168 et #169) | Textes inventés : « Réponse attendue : X », « +N points » ; « Aucun gagnant » est du CDC ; « Question N / total » aussi pour une SPEED. |
| #138 (décision #170) | Le quiz n'est lu qu'à l'entrée ; `GET /questions/:id` à chaque `question_open` SPEED ; échec silencieux, écran entier, jamais la réponse d'une autre question. |
| 008 CA-26 et CA-30 (décision #171) | Chrono suspendu pendant `QUESTION_BUZZED`, reparti de `remaining_seconds` au `buzz_unlocked`. |
| 008 CA-30, CA-32 et CA-33 (décision #172) | Un résumé SPEED se reconnaît à `winner` ; il clôt depuis `QUESTION_OPEN` comme depuis `QUESTION_BUZZED` ; scores du `ranking` par `participant_name`. |

### Précisions posées par la tranche 6 (`feat(pilot): show the final ranking when the game completes`)

Trous du CDC comblés par le comportement le plus simple (détail : `docs/decisions/DECISIONS.md`). La première ligne est un constat reporté d'office : le cas n'arrive pas pendant une partie jouée ; les autres lignes sont des choix de l'agent, à challenger, jamais du CDC.

| Sujet | Ce que la tranche applique |
|---|---|
| 008 CA-41, part `/pilot/results` (décision #173) | `/pilot/results` n'est ouvert que si la partie est `COMPLETED` ; sans partie terminée (rechargement, adresse saisie, partie en cours ou inconnue, `IN_ERROR`), retour au dashboard. |
| 008 CA-6 et CA-22 (décision #175) | `game_completed { ranking }` pose `COMPLETED` et le classement dans `GameStateService`, jamais par un `game_state_sync` ; `Play` navigue vers `/pilot/results` par un `effect()` sur le statut ; un nouveau `initFromGame()` oublie le classement précédent. |
| 008 CA-42 et CA-44 (décisions #174 et #175) | Podium : une ligne par participant de rang 1, 2 ou 3 (jusqu'à plus de trois lignes avec des ex æquo), pastille « Or », « Argent » ou « Bronze » selon le rang, rang, nom, « N pts » et temps cumulé « 18,2 s » ; textes et mise en forme inventés. |
| #136 (décision #174) | « Classement complet » : tous les participants de `game_completed`, podium compris, rangs tels que le hub les donne ; la maquette ne montre que les rangs 4 et suivants. |
| 008 CA-47 (décision #174) | « Nouvelle partie » mène à `/games/new` ; absent tant qu'une partie est active (`isPiloting()`). |

## 5. Tranches ordonnées

Une ligne par tranche, une PR chacune. Titres indicatifs. « Smoke » : `oui` = bloc PowerShell lancé par Olivier. Les étapes dormantes d'une tranche (types, traitement des messages) sont des `chore`.

| # | Titre de commit | Type | CA visés | Smoke | Dépend de |
|---|---|---|---|---|---|
| 0 | `docs(specs): frame the first real game on the Angular side` | docs | ce document, #130 à #148 | non | (cette PR) |
| H1 | hub : corriger `connected_buzzers` (usernames) | fix (hub) | US-ANG-001 CA-30 | oui | 0 |
| H2 | hub : `DELETE /games/:id` | feat (hub) | US-010 CA-47 à 51 | oui | 0 |
| S | `chore(scripts): create a theme, ten questions and a quiz on the local hub` | chore | aucun (outillage, #133 et #149) : `scripts/seed-first-quiz.ps1` | non | aucune |
| 1 | `feat(games): create a game for a chosen quiz and its participants` | feat | 006 CA-13, 15, 17 à 28 ; `GameService`, `QuizService` (liste), `initFromGame()`, route `/games/new` | oui | H2 |
| 2 | `feat(lobby): see the connected buzzers and start the game` | feat | 007 CA-1, 3, 5 à 11, 13 à 23 réécrits ; `activeGameGuard`, routes `/pilot/*` (lobby), `reset()` | oui | 1, H1, H2 |
| 3 | `feat(pilot): play an MCQ question from its title to its correction` | feat | 008 CA-1, 2, 4, 5, 8 à 21 ; messages `error`, `QuizService.getById` | oui | 2 |
| 4 | `feat(pilot): abandon a game in progress` | feat | #137, retour au dashboard (#146) | oui | 3, H2 |
| 5 | `feat(pilot): play a SPEED question from the buzz to the decision` | feat | 008 CA-23 à 30, 32 à 34 ; réponse attendue (#138) | oui | 3 |
| 6 | `feat(pilot): show the final ranking when the game completes` | feat | 008 CA-6, 22, 41, 42, 44, 47 réécrits | oui | 5 |
| 7 | `test(pilot): play a whole game from the lobby to the final ranking` (titre choisi par Olivier le 2026-12-01 ; remplace `play a whole game on the real hub`) | test | parcours complet jusqu'à `game_completed` | oui, sur le vrai hub | 1 à 6 |

Remarques :
- La tranche 1 navigue vers `/pilot/lobby`, absente jusqu'à la tranche 2 : NG04002 d'ici là (précédent #99), consigné en dette.
- « Abandonner la partie » (tranche 4) suit le MCQ (#147). Le SPEED (tranche 5) dépend du MCQ seul, pas de l'abandon : c'est le plus simple, les deux tranches ne partagent aucun code. Entre le démarrage (tranche 2) et l'abandon (tranche 4), une partie bloquée n'avait pas de sortie par l'interface : la tranche 4 la livre.
- Le hub fait suivre H2 d'une note : le chrono et la mémoire du pilote ne sont pas rattachés à la partie (`ws-route.ts:45`) ; un `timer_end` tardif peut survivre à la suppression.
- Les CA de couverture ne se livrent pas par tranche : la couverture relève de la méthode TDD.
- Aucun CA n'est supprimé ni renuméroté : les CA repoussés sont inscrits dans `DEBTS.md` avec leur condition de réouverture.
