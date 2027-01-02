# Jalon : préparer ses quiz depuis Angular

> **Datation** : relevé d'Angular au HEAD `86cd8fa` (main) et du hub au HEAD `aa7293a` (main), le 2026-12-05. Le réel fait foi : re-confronter le code avant chaque tranche (numéros de ligne compris).
> **Source** : cadrage du 2026-12-05 (`grill-cadrage` avec Olivier, section 1 « Préparer ses quiz depuis Angular », décisions Q2 à Q10), reporté ici par la décision #202, puis réponses d'Olivier aux questions Q-A, Q-B et Q-C (#203 à #205).
> Document de cadrage, pas une US : il ne crée, ne retire et ne renumérote aucun CA. **Différence de forme avec `JALON-parties.md`** : les réécritures sont écrites **dans les US** (`US-ANG-003`, `US-ANG-004`), marquées « réécrit le 2026-12-05 », parce que le cadrage dit ces CA « réécrits » ; ce document les résume (§ 3) et y renvoie (choix de l'agent, à challenger). Le hub n'est pas modifié par cette PR.

## Objectif

Le maître de jeu, depuis Angular : parcourt toutes ses questions page par page, crée, modifie et supprime une question, liste ses quiz, compose un nouveau quiz, le modifie et le supprime (avec ses parties terminées). Le script `scripts/seed-first-quiz.ps1` (#133) n'est plus le seul moyen de créer du contenu.

**Hors jalon** (ne pas rouvrir, `DEBTS.md`) : filtres des questions (US-ANG-003 CA-4 à 7, US-006 du hub) et des quiz (US-ANG-004 CA-5 et 6, US-008 CA-18 du hub) ; résumé par niveau d'un quiz (US-ANG-004 CA-3, `by_level`, #205) ; médias (US-ANG-003 CA-33 à 39, US-016 du hub) ; `PATCH` d'une question (US-007 du hub) ; glisser-déposer dans la composition (Q5).

## 1. Ce que le hub sert vraiment

Relevé dans le code du hub (lecture seule), `main` `aa7293a`.

**Commun** : toute erreur est `{ status, error, message }`, le code est dans `error` (Angular le lit déjà ainsi : `hubCodeOf`, `game-create.ts:22`). Pagination `sendPage` (`common/send-page.ts:6-8`) : défauts `page=1`, `limit=20`, `limit` ≤ 100, sinon `400 INVALID_PAGINATION` ; réponse `{ data, page, limit, total, total_pages }` ; une page au-delà de la dernière répond `200` avec `data: []`.

| Route | Réponse | Limites et erreurs |
|---|---|---|
| `GET /api/v1/questions?page&limit` (`question-route.ts:101`) | Page de questions complètes | **Aucun filtre** ; tri `created_at` puis `id` décroissants (`sqlite-question-repository.ts:72`) |
| `GET /api/v1/questions/:id` | Question complète (`correct_answer`, `choices` pour MCQ compris) | `400 INVALID_UUID`, `404 NOT_FOUND` |
| `POST /api/v1/questions` | `201` | `400 VALIDATION_ERROR`, `INVALID_THEME`, `UNKNOWN_FIELDS`, `INVALID_BODY` ; `409 QUESTION_ALREADY_EXISTS` (titre, sans casse) |
| `PUT /api/v1/questions/:id` (`question-route.ts:105`) | `200` ; un `PUT` identique répond `200` | Sans schéma ajv ; `type` obligatoire ; `400 TYPE_CHANGE_NOT_ALLOWED` ; `choices` sur une SPEED : `400` ; `id` accepté dans le corps s'il égale l'URL (`ID_MISMATCH` sinon) ; mêmes erreurs que `POST` ; `404 NOT_FOUND` |
| `DELETE /api/v1/questions/:id` (`question-route.ts:139`) | `204` | **Aujourd'hui `500`** si la question appartient à un quiz ou a été jouée (contrainte de clé étrangère). Tranche hub 1 : `409 QUESTION_IN_QUIZ` (US-008 CA-43) et `409 QUESTION_IN_GAME` (question jouée dans une partie, terminée ou non, mais retirée de tout quiz, décision d'Olivier dans la session hub, pas encore sur `main` du hub) |
| `GET /api/v1/quizzes?page&limit&name` (`quiz-route.ts:30`) | Par quiz `id`, `name`, `created_at`, `last_updated_at`, `question_summary { total, by_level }` | `by_level` porte toujours les cinq niveaux (`question-summary.ts:7-8`) ; filtre `name` existant, non utilisé (Q9) |
| `GET /api/v1/quizzes/:id` (`quiz-route.ts:21`) | `id`, `name`, `question_ids` (ordre du quiz), dates | `400 INVALID_UUID`, `404 NOT_FOUND` |
| `POST /api/v1/quizzes` (`quiz-route.ts:35`) | `201` | 10 questions au moins ; nom 3 à 40 caractères, majuscule initiale ; `409 QUIZ_ALREADY_EXISTS`, `404 QUESTION_NOT_FOUND`, `400 VALIDATION_ERROR`, `UNKNOWN_FIELDS`, `INVALID_BODY`, `INVALID_UUID` |
| `PUT` et `DELETE /api/v1/quizzes/:id` | **`405`** | Tranche hub 2 (US-008 CA-27 à 35) et tranche hub 3 (CA-36 à 42 : `403 QUIZ_IN_USE` pour un quiz d'une partie active, CA-38 ; cascade des parties terminées, Q6). `QUIZ_IN_USE` et `QUESTION_IN_QUIZ` sont absents de `common/error-codes.ts` |

**Bornes d'une question** (`default-question-service.ts:209-217`, `249-250`) : `level` 1 à 5, `time_limit` 5 à 60, `points` 1 à 50, entiers, **sans pas** ; titre de 10 à 250 caractères après `trim` et réduction des espaces, majuscule initiale ; MCQ : 4 choix de 1 à 40 caractères, distincts sans casse, réponse parmi les choix ; SPEED : réponse de 1 à 40 caractères.

**Le hub relit quiz et questions à chaque question d'une partie** (`games/repository-quiz-questions.ts:16`, `28`) : une modification de contenu pendant une partie est vue à la question suivante (voir § 4, trou de Q7).

## 2. Tableau par US

| US | CA nécessaires | CA repoussés | Raison | Condition de réouverture |
|---|---|---|---|---|
| **003** questions | 8, 9 (réécrits) ; 10 à 12 (12 réécrit) ; 13 à 32 (13, 24, 25, 26, 30, 31 réécrits ; 14, 15 précisés) | 4 à 7 ; 33 à 39 | Filtres (Q2, Q8) ; médias sans son firmware (Q2) | Plusieurs centaines de questions ; le firmware sait jouer un son |
| **004** quiz | 1, 2 (réécrit), 4, 7 à 18 (11 réécrit, 12 gardé, à revérifier) | 3 ; 5 ; 6 | 3 livré (#328) ; 5, 6 : filtre `name` (Q9) | Plusieurs dizaines de quiz |
| **011** composer un quiz | tous (CA-1 à 27, rédigés le 2026-12-06, #213) : tranche 6 = création, tranche 7 = édition | | Glisser-déposer écarté (Q5) ; filtres de la banque (Q2, Q8) | La 101e question (CA-12) |

CA-1 à 3 d'US-ANG-003 sont déjà livrés (#120, #121). Détail des réécritures dans les US elles-mêmes ; décisions : `docs/decisions/DECISIONS.md` #202 à #207.

## 3. Réécritures (écrites dans les US)

| CA | Résumé | Source |
|---|---|---|
| 003 CA-8, CA-9 | `Paginator` existant (`shared/ui/paginator` : « Précédent », « Page N sur M », « Suivant »), rendu si `total_pages > 1` (précédent `game-list.html:41`) ; `GET /questions?page=N&limit=20`, sans filtre ; après une suppression qui vide la page, dernière page (motif `isPastTheEnd`, `game-list.ts:23-25`, `63`) | Q8, #206 (5) |
| 003 CA-10 | Inchangé ; **livré par la tranche 3** (édition), pas la 4 | #206 (4) |
| 003 CA-12 | `204` : liste rechargée (dernière page si vide) ; `409 QUESTION_IN_QUIZ` : toast « Cette question appartient à un ou plusieurs quiz » ; `409 QUESTION_IN_GAME` : toast « Cette question a été jouée dans une partie » ; sans rechargement ; toute autre erreur : toast « La question n'a pas pu être supprimée » | cadrage, #206 (9), #207 |
| 003 CA-13 | Défauts : MCQ, niveau 3, 30 s, **10 points** ; aucun thème : sélecteur vide, formulaire invalide, sans message | Q4, #206 (1, 10) |
| 003 CA-15 | `400 INVALID_UUID` traité comme `404` (retour à la liste et toast) ; `404` sur `PUT` : toast générique, sans navigation | #206 (8) |
| 003 CA-24, CA-25 | Durée 5 à 60 s, pas 5, défaut 30 ; points 1 à 50, pas 1, défaut 10 | Q4 |
| 003 CA-26 | Titre : 10 à 250 caractères après `trim`, majuscule initiale, message en ligne ; tout autre `400` du hub : toast générique de CA-29 | #206 (2) |
| 003 CA-30, CA-31 | `PUT` de la question entière (avec `type`, sans `choices` pour une SPEED, jamais `id`), émis même sans modification ; `200` : liste et toast « Question mise à jour » ; « Aucune modification détectée » supprimé | Q3, #206 (3) |
| 004 CA-2 | Nom, `question_summary.total`, dates | Q9, #205 |
| 004 CA-11 | Confirmation « Supprimer le quiz et ses N parties terminées ? » (N = 0 : « Supprimer le quiz ? »), N lu sur une page `GET /games?page=1&limit=100` ; `204` : liste rechargée, toast « Quiz supprimé ». **Remplacé par #349** : phrase fixe, sans compter | Q6, #204, #349 |
| 004 CA-12 | `403 QUIZ_IN_USE` gardé, livré par la tranche 8 (code lu dans le corps ; code et `204` lus dans le hub `7295620`, jamais appelé en vrai) | #206 (11), #216 |

## 4. Pièges de code relevés (pour les tranches)

- **`QuestionService.getById` est celui de `Play`** : il ne rend que `correct_answer` (`question.service.ts:73-77`, #138), lu par `play.ts:60`. L'édition (tranche 3) ajoute une lecture complète distincte, sans changer ce que `Play` reçoit.
- **`QuestionService.list()` est figé à `page=1&limit=20`** (`question.service.ts:54-56`) et appelé par `QuestionList` dans un `forkJoin` avec les thèmes (`question-list.ts:37`) ; `count()` (dashboard) est un autre appel. La tranche 1 lui donne une page.
- **`QuizService.list()` a trois appelants** (`game-create.ts:70`, `game-list.ts:75`, `latest-games.ts:42`) qui attendent l'index `{ id, name }` des 100 plus récents : la liste paginée des quiz (tranche 5) est une méthode distincte. **`QuizService.getById` est appelé par `Play`** (`play.ts:41`) et ne rend que `question_ids` (`quiz.service.ts:14-16`, `28-32`) : l'édition d'un quiz (tranche 7) a besoin de `name`, sans casser `Play`.
- **`limit=100` devient destructif en édition** (tranche 7) : le formulaire de quiz charge une page de 100 questions (Q8) ; une question du quiz absente de cette page ne serait pas cochée, et le `PUT` la retirerait en silence. **Réglé le 2026-12-06 par US-ANG-011 CA-11** : la question hors page reste dans la sélection (titre inconnu) et n'est plus retirée en silence ; il ne restait que l'impossibilité de la cocher, **réglée le 2027-01-02** : toutes les questions sont chargées (CA-12, décision #360).
- **Trou de Q7 après un rechargement** (#203) : Q7 compte sur les liens désactivés et `noActiveGameGuard` ; mais une partie `OPEN` ou `QUESTION_*` rechargée laisse l'état initial (#182, dette « Partie active `OPEN` ou `QUESTION_*` sans signal propre ») : Contenu reste ouvert, et le hub relit quiz et questions à chaque question. Accepté en dette, puis fermé le 2027-01-02 (#356) : le guard attend le premier sync du hub.
- **Le code d'erreur est dans `error`** (`{ status, error, message }`) : réutiliser la lecture de `hubCodeOf` (`game-create.ts:21-23`), pas `status` seul, pour distinguer `QUESTION_IN_QUIZ` de `QUESTION_IN_GAME`, et `QUESTION_ALREADY_EXISTS` des autres `409`.
- **Sidebar et routes** : « Quiz » est absent de `contentLinks` (`sidebar.ts:23-26`) et `/content/quizzes` d'`app.routes.ts:38` ; la tranche 5 ajoute les deux dans le groupe `content`, sous `noActiveGameGuard`. `/content/questions/new` et `/content/questions/:id` viennent avec les tranches 2 et 3, dans le même groupe.
- **`ThemeService.list()` plafonne à 100 thèmes** (`theme.service.ts:28`) : le sélecteur de thème du formulaire en hérite (dette « Au-delà de 100 thèmes »).
- **Durée hors pas** : Angular ne produit que des multiples de 5 ; une question existante à 7 s (créée par l'API) est ouverte en édition avec sa valeur lue, gardée tant que le curseur n'est pas touché (tranche 3, #210 ; dette 🟡).
- **Maquettes** `quiz-buzzer-question-form.html` (durée 5 à 120, points 50 à 500 par 50, défauts 30 s et 200 pts) et `quiz-buzzer-question-form-speed.html` (durée 5 à 60, défauts 15 s et 300 pts) : les bornes du hub priment (Q4) ; l'écart de maquette est noté, la maquette n'est pas modifiée (#206 (7)).
- **Réponse d'un `POST` ou `PUT` de quiz non lue** : seuls le statut et `error` comptent ; succès : liste et toast (#206 (12)). La forme de la réponse du `PUT` d'un quiz n'est pas fixée par le hub.
- **N de la confirmation (tranche 8)** : Q-B dit « compter les `quiz_id` égaux » sur une page de 100 ; une partie active du même quiz serait comptée aussi (le hub refuse alors par `403`, CA-12), et l'échec de `GET /games` à la confirmation n'est pas tranché : **tranché à la tranche 8** (décision #216) : échec de `GET /games` = toast, ni dialogue ni suppression ; partie active comptée dans N.
- **Après une suppression en cascade** (tranche 8), le sync d'Angular montre la plus récente partie terminée restante (constat de la session hub ; aucun code Angular).

## 5. Tranches ordonnées

Une ligne par tranche, une PR chacune. Titres du cadrage. « Smoke » : `oui` = bloc PowerShell lancé par Olivier.

| # | Titre de commit | Type | CA visés | Smoke | Dépend de |
|---|---|---|---|---|---|
| 0 | `docs(specs): frame the quiz preparation milestone on the Angular side` | docs | ce document, US-ANG-003 et 004 amendées, #202 à #207 | non | (cette PR) |
| 1 | `feat(questions): page through the questions` | feat | 003 CA-8, 9 (réécrits) | oui : première pagination des questions sur le vrai hub (plus de 20 questions) | 0 |
| 2 | `feat(questions): create a question` | feat | 003 CA-13, 16, 18 à 29 (13, 24, 25, 26 réécrits) ; bouton « Nouvelle question », route `/content/questions/new` | oui : création MCQ et SPEED, refus du hub (`409`, `400`) vus en vrai | 0 |
| 3 | `feat(questions): edit a question` | feat | 003 CA-10, 14, 15, 17, 30 à 32 (30, 31 réécrits) ; lecture complète distincte de celle de `Play` | oui : `PUT` réel, question jouée ensuite avec ses nouvelles valeurs | 2 |
| 4 | `feat(questions): delete a question` (**livrée**, #211 ; smoke attendu) | feat | 003 CA-11, 12 (réécrit) | oui : `204`, `409 QUESTION_IN_QUIZ`, `409 QUESTION_IN_GAME` sur le vrai hub | 1 ; **tranche hub 1** |
| 5 | `feat(quizzes): list the quizzes` (**livrée**, #212 ; smoke attendu) | feat | 004 CA-1, 2 (réécrit), 4, 7, 13 à 18 ; route `/content/quizzes`, lien « Quiz » | oui : rendu jamais vu | 0 |
| 6 | `feat(quizzes): compose a new quiz` (**livrée**, #214 ; smoke attendu) | feat | US-ANG-011 ; 004 CA-9 (« Nouveau quiz ») | oui | 5 ; **`docs(specs): write US-ANG-011, compose a quiz`** |
| 7 | `feat(quizzes): edit a quiz` (**livrée**, #215 ; smoke attendu) | feat | 004 CA-8 ; part édition d'US-ANG-011 | oui : `PUT` réel, quiz joué ensuite | 6 ; **tranche hub 2** |
| 8 | `feat(quizzes): delete a quiz` (**livrée**, décision #216 ; smoke attendu) | feat | 004 CA-10, 11 (réécrit), 12 | oui : cascade des parties terminées, `403` d'une partie active | 5 ; **tranche hub 3** |

Remarques :
- Les tranches 4, 7 et 8 sont bloquées par le hub (`500`, `405`, `405` aujourd'hui), comme le prévoit le cadrage. Ordre proposé : 1, 2, 3, 5, puis 4, 6, 7, 8 selon les livraisons du hub et d'US-ANG-011.
- CA-10 (crayon) passe de la tranche 4 (cadrage) à la tranche 3 : sans lui l'édition n'est atteignable que par l'URL (#206 (4)). Le crayon (004 CA-8) et « Nouveau quiz » (004 CA-9) ne sont affichés qu'avec les tranches 7 et 6 ; la corbeille d'un quiz (004 CA-10 à 12) avec la tranche 8.
- **Ce que la session US-ANG-011 devait régler** (**réglé le 2026-12-06**, US-ANG-011 CA-2, 10, 11, 12, 15, 17, 23 ; lien d'US-ANG-006 CA-17 : valide dès la tranche 6, sans changement) : préremplissage par l'ordre des `question_ids` et le nom (`QuizService.getById` n'expose pas `name`) ; question du quiz absente de la page `limit=100` (retrait silencieux au `PUT`) ; `409 QUIZ_ALREADY_EXISTS` au renommage ; moins de 10 questions ; le lien d'US-ANG-006 CA-17 vers `/content/quizzes/new` (§ 6).

## 6. Hors jalon repéré en chemin (non traité)

- **US-ANG-006 CA-17** : le lien « créez d'abord un quiz » vers `/content/quizzes/new` devient possible après la tranche 6 ; #133 (« contenu créé par un script ») est dépassée par ce jalon (#202). Tranché par US-ANG-011 comme « sans changement de code », puis **corrigé par #214** : `GameCreate` n'avait pas de lien, la route seule existait ; **lien livré par la tranche 7** (#215).
- **US-ANG-002 CA-2, métrique « Quiz »** : écrit « route `GET /api/v1/quizzes` absente du hub », périmé ; la métrique restait `—`. Livrée le 2027-01-02 (#355).
- **`ARCHITECTURE-TECHNIQUE-ANGULAR.md`** cite `content/questions/question-list.component.ts` (l.63, l.266) : chemins anciens, non corrigés ici.
- **Statuts d'US** : US-ANG-003 et US-ANG-004 sont corrigés par cette PR ; les autres statuts périmés restent dans la dette « Statuts d'US périmés non corrigés par le jalon ».
