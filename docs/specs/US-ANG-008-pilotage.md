# US-ANG-008 — Pilotage en direct : questions MCQ, SPEED, classement et résultats

> **Jalon « première partie réelle »** : les CA nécessaires, repoussés ou réécrits pour une première partie réelle sont dans [`JALON-premiere-partie-reelle.md`](JALON-premiere-partie-reelle.md). Aucun CA de cette US n'est modifié, retiré ni renuméroté.
> **Jalon « ambiance de partie »** (2026-12-06) : CA-5, CA-35, CA-36 et CA-40 sont réécrits ou précisés (décisions #217 à #219), détail dans [`JALON-ambiance-de-partie.md`](JALON-ambiance-de-partie.md).
> **Classement intermédiaire plein écran** (2026-12-15) : CA-3, CA-37, CA-38, CA-39 et CA-70 sont réécrits ou précisés (décision #278, qui remplace la fenêtre compacte de #220) ; CA-35, CA-36 et CA-40 sont inchangés.
> **Pilotage en trois zones** (2026-12-17) : nouvelle disposition (table vue de dessus, classement permanent), CA-71 à CA-85 ajoutés (décision #308, maquette [`quiz-buzzer-pilotage.html`](../quiz-buzzer-pilotage.html)) ; CA-3, CA-37 à CA-39, CA-57, CA-59, CA-60, CA-63 à CA-68 remplacés, CA-61, CA-69 et CA-70 précisés.
> **Classement permanent** (2026-12-18) : CA-83, CA-84 et CA-85 précisés (décision #312, choix d'Olivier A à G et lectures annoncées) ; CA-3, CA-37, CA-38 et CA-39 retirés du code (`Ranking` plein écran supprimé).
> **Image et son avant une question** (2026-12-23) : CA-86 à CA-88 ajoutés (décision #323).
> **Chrono recalé sur le hub** (2026-12-25) : CA-11, CA-23 et CA-30 précisés, CA-89 ajouté (décision #332, le hub envoie `timer_tick` depuis sa décision #285).
> **Détail par question** (2026-12-12) : CA-41, CA-42, CA-45 et CA-46 sont réécrits ou précisés (décision #256, qui remplace #136 sur ce point) ; le tableau est construit en mémoire des seuls messages reçus pendant la partie.

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** piloter le déroulement de chaque question (MCQ et SPEED), afficher le classement intermédiaire à la demande et consulter les résultats finaux,
> **afin d'** animer la partie en temps réel de la première question jusqu'à la fin.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `GameStateService` (dispatch complet) ≥ 90 %. Couverture `PlayComponent`, `McqControlComponent`, `SpeedControlComponent` ≥ 70 %.

---

### Orchestration — `PlayComponent`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | `PlayComponent` est affiché dès que `GameStateService.status()` est `OPEN`, `QUESTION_TITLE`, `QUESTION_OPEN`, `QUESTION_BUZZED` ou `QUESTION_CLOSED` | `activeGameGuard` garantit l'accès |
| CA-2 | `PlayComponent` monte `McqControlComponent` si `questionType === 'MCQ'`, `SpeedControlComponent` si `questionType === 'SPEED'` | Routage conditionnel via `@switch` sur la scène de `Play` (`GameStateService.state().questionType`, hors `OPEN`) *(corrigé le 2026-12-13 : `@if` devenu `@switch` par `feat(pilot): show the SPEED spotlight and the player strip like the mockup`)* |
| CA-3 | **Retiré du code le 2026-12-18 (#312).** **Remplacé par CA-85 (2026-12-17, #308).** `RankingComponent` (overlay) est monté si `GameStateService.state().ranking !== null` *(réécrit le 2026-12-15, #278)* | Plein écran comme la maquette `quiz-buzzer-pilotage-ranking.html` (`position: fixed; inset: 0`, fond ambiant accentué), par-dessus la barre du haut, la barre latérale et le pied d'actions ; dialogue modal (`aria-modal="true"`) ; l'état de la partie n'est pas modifié |
| CA-4 | `SoundPanelComponent` est monté dans tous les états du pilotage ; `PlayerListComponent` (bandeau des joueurs) en SPEED et en `OPEN` (CA-63) | *(Réécrit le 2026-12-13, décision #274 : plus de colonnes latérales.)* *(Depuis le 2026-12-18, #310 : `PlayerList` est retiré ; la table (`PilotTable`, CA-77) est montée dans tous les états, le panneau des sons dans la colonne de droite (CA-71).)* *(`SoundPanelComponent` : livré par le jalon [« sons et jingles »](JALON-sons-et-jingles.md), 2026-12-06, #223 ; contenu dans [US-ANG-005](US-ANG-005-gestion-jingles.md) CA-11 à CA-19)* |
| CA-5 | En état `OPEN` (entre deux questions), un bouton est actif : « Déclencher la question » ; **avant la première question** (`questionIndex === null`), « Lancer la première question », précédé du nom du quiz et de « N questions » *(réécrit le 2026-12-06, #217)* | `trigger_title` envoyé au clic dans les deux cas ; aucun nouveau message |
| CA-6 | Si `GameStateService.status()` passe à `COMPLETED`, navigation vers `/pilot/results` | Via `effect()` sur le signal |
| CA-7 | Si `GameStateService.status()` passe à `IN_ERROR`, un banner d'erreur bloquant est affiché | Pas de navigation automatique. **Réécrit par la décision #329** : le hub ne donne les résultats que d'une partie terminée (`409 GAME_NOT_COMPLETED`), le maître ne peut donc pas consulter de résultats partiels ; le banner propose seulement le retour au tableau de bord (US-ANG-010 CA-24 à CA-26). `IN_ERROR` vient du message `error` `INTERNAL_ERROR` (US-ANG-010 CA-24) |

---

### Workflow MCQ — `McqControlComponent`

#### État `QUESTION_TITLE`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-8 | À la réception de `question_title`, le titre, le numéro de question et le `time_limit` sont affichés | `GameStateService.dispatch()` a mis à jour le signal. Depuis `feat(pilot): align the header and gauge with the mockup` (décision #272) : le numéro est dans l'en-tête (CA-51), le `time_limit` est le « / Ls » de la jauge (CA-54) |
| CA-9 | Un bouton "Afficher les choix" envoie `{ type: 'trigger_choices' }` | Désactivé après clic jusqu'à la réception de `question_choices` |
| CA-10 | Le bouton "Afficher les choix" est désactivé après clic jusqu'à la réception de `question_choices` | Idempotence via signal `isWaiting` local |

#### État `QUESTION_OPEN` (MCQ)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-11 | À la réception de `question_choices`, les 4 choix A/B/C/D sont affichés, le chronomètre démarre | Chrono calculé localement depuis `started_at` — resynchronisé sur `timer_tick` *(précisé le 2026-12-25, #332 : voir CA-89)* |
| CA-12 | En MCQ, les réponses reçues (`player_answered`) s'affichent dans les pastilles des votants (CA-57) : nom, choix, temps | *(Réécrit le 2026-12-13, décision #274.)* |
| CA-13 | Le compteur de réponses reçues est affiché sous forme `N / total` | Mis à jour à chaque `player_answered` |
| CA-13b | Quand la liste des buzzers est inconnue (aucun `game_state_sync` accepté encore, ou socket non authentifiée, reconnexion comprise), le compteur affiche `N / —` ; sinon `N / M` comme en CA-13 | Même règle que le lobby (US-ANG-007 CA-26, décision #264) : `!buzzersKnown() \|\| !isConnected()`. N, `all_answered` et « Corriger » ne changent pas. Retour à `N / M` sans rechargement. Le dashboard garde la dernière liste (CA-12). Décision #265. |
| CA-14 | À la réception de `all_answered` : bouton "Corriger" activé | `GameStateService.canCorrect()` passe à `true` |
| CA-15 | À la réception de `timer_end` : chrono figé à 0, bouton "Corriger" activé | `GameStateService.canCorrect()` passe à `true` |
| CA-16 | Un clic sur "Corriger" (quand `canCorrect()` est `true`) envoie `{ type: 'trigger_correction' }` | Bouton désactivé immédiatement après envoi |
| CA-17 | Si le serveur retourne `error { code: 'ANSWERS_PENDING' }` : toast d'erreur "Des joueurs n'ont pas encore répondu" | Le bouton reste désactivé |

#### État `QUESTION_CLOSED` (MCQ)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-18 | À la réception de `question_result_summary` : la bonne réponse est mise en évidence (vert), les mauvaises grisées | Conforme au champ `correct_answer` du message |
| CA-19 | En MCQ, les résultats par participant s'affichent dans les cartes de choix et les non-votants (CA-57, CA-58, CA-60) | Issu de `results[]` dans `question_result_summary` *(réécrit le 2026-12-13, décision #274)* |
| CA-20 | Les scores cumulés (`ranking[]` de `question_result_summary`) sont mis à jour sur les cartes du bandeau (CA-64) | *(Réécrit le 2026-12-13, décision #274.)* *(Depuis le 2026-12-18, #310 : bandeau retiré ; le score cumulé se lit sur la tuile du buzzeur SPEED (CA-79) jusqu'au classement permanent (CA-83).)* |
| CA-21 | Un bouton "Question suivante" envoie `{ type: 'trigger_next_question' }` | Désactivé immédiatement après envoi |
| CA-22 | Si c'est la dernière question, `game_completed { ranking }` → `COMPLETED` posé localement, navigation vers `/pilot/results` | Via `effect()` dans `PlayComponent` |

---

### Workflow SPEED — `SpeedControlComponent`

#### État `QUESTION_OPEN` (SPEED)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-23 | À la réception de `question_open` : titre affiché, chrono démarré immédiatement depuis `started_at` | `GameStateService.dispatch()` détecte `question_type: 'SPEED'` et monte `SpeedControlComponent` |
| CA-24 | Les boutons « Valider » et « Invalider » sont absents en `QUESTION_OPEN` (aucune action avant un buzz) ; ils apparaissent au buzz (CA-26, CA-67) | *(Réécrit le 2026-12-13, décision #274 : « absents » au lieu de « désactivés ».)* |
| CA-25 | À la réception de `timer_end` en `QUESTION_OPEN` : chrono figé à 0, aucune action requise côté Angular | Le serveur clôt automatiquement — Angular reçoit `question_result_summary` directement |

#### État `QUESTION_BUZZED`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-26 | À la réception de `buzz_locked` : nom du buzzeur affiché en évidence, chrono suspendu, boutons "Valider" et "Invalider" activés | `GameStateService.dispatch()` met à jour `currentBuzzer` et passe à `QUESTION_BUZZED` |
| CA-27 | `PlayerListComponent` marque le buzzeur comme "Buzzé" et les autres comme "Bloqué" | Basé sur `currentBuzzer` et `connectedBuzzers` *(depuis la décision #274 : le buzzeur n'a plus de carte dans le bandeau en `QUESTION_BUZZED`, le spotlight le montre (CA-64, CA-65, CA-67) ; les autres restent « Bloqué »)* *(depuis le 2026-12-18, #310 : ce sont les tuiles de la table (CA-79) : le buzzeur mis en avant à sa place, les autres « Bloqué », un invalidé « Invalidé »)* |
| CA-28 | Un clic sur "Valider" envoie `{ type: 'validate_answer' }` | Les deux boutons désactivés immédiatement |
| CA-29 | Un clic sur "Invalider" envoie `{ type: 'invalidate_answer' }` | Les deux boutons désactivés immédiatement |
| CA-30 | À la réception de `buzz_unlocked` : chrono reprend depuis `remaining_seconds`, boutons désactivés, joueurs non invalidés repassent en "Prêt" | `currentBuzzer` remis à `null`, statut → `QUESTION_OPEN` *(depuis la décision #274 : les boutons sont retirés, comme tout `QUESTION_OPEN` (CA-24))* |
| CA-31 | **Retiré le 2026-12-14 (décision #276)** : le hub n'émet jamais `timer_end` en `QUESTION_BUZZED` (il suspend son chrono au buzz, décision hub #143), le hint « Temps écoulé — décidez maintenant » n'existe plus. Numéro conservé. | Si un `timer_end` arrivait malgré tout, aucun hint ; les boutons « Valider » et « Invalider » restent actifs, Angular n'envoie rien automatiquement |

#### État `QUESTION_CLOSED` (SPEED)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-32 | À la réception de `question_result_summary` (SPEED) : affichage du gagnant (ou "Aucun gagnant") et des points attribués | `winner` issu de `question_result_summary` — `null` si aucun gagnant |
| CA-33 | Les scores cumulés (`ranking[]` de `question_result_summary`) sont mis à jour sur les cartes du bandeau (CA-64) | *(Réécrit le 2026-12-13, décision #274.)* *(Depuis le 2026-12-18, #310 : voir CA-20.)* |
| CA-34 | Comportement de "Question suivante" identique à MCQ (CA-21 et CA-22) | Même implémentation dans `PlayComponent` |

---

### Classement intermédiaire — bouton « Classement aux buzzers » (`RankingComponent` retiré, #312)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-35 | Le bouton « Afficher le classement » est dans `Play` (le `SoundPanel` n'est pas livré), visible en `QUESTION_CLOSED` et en `OPEN` après au moins une question jouée ; absent avant la première question et pendant une question *(réécrit le 2026-12-06, #218)* | Le hub accepte aussi les autres états (US-014 CA-2) : Angular ne les propose pas, pour ne pas montrer le classement aux buzzers pendant qu'ils répondent |
| CA-36 | Un clic envoie `{ type: 'trigger_intermediate_ranking' }` | Via `Play` → `ws.send()` ; le bouton n'est jamais désactivé (message sans effet de bord) *(précisé le 2026-12-06, #218)* |
| CA-37 | **Retiré du code le 2026-12-18 (#312).** **Remplacé par CA-85 (2026-12-17, #308).** À la réception de `intermediate_ranking` : `GameStateService.state().ranking` est mis à jour (chaque ligne garde son `participant_order`, hub US-014 CA-3), `RankingComponent` monté en plein écran *(précisé le 2026-12-15, #278)* | Le workflow en cours n'est pas interrompu. Une ligne sans `participant_order` est acceptée ; une ligne dont `participant_order` n'est pas un nombre fait ignorer le message, comme un score mal typé |
| CA-38 | **Retiré du code le 2026-12-18 (#312).** **Remplacé par CA-85 (2026-12-17, #308).** L'overlay montre, comme la maquette : une barre (icône `bar-chart-3`, « Classement intermédiaire », nom du quiz en sous-titre, pastille « Diffusé aux buzzers » à point vivant, « Fermer » / ESC) ; le surtitre « Classement à mi-parcours » (icône `trophy`) ; le titre « Voici où en sont *les N joueurs* » (N = nombre de lignes du classement ; « Voici où en est *le joueur* » pour un seul) ; la méta « Après N questions sur M · K questions restantes » (N = questions jouées = `questionIndex + 1`, M = total du quiz, K = M − N, singulier jusqu'à 1) ; puis une ligne par participant, dans l'ordre du hub : rang, avatar à l'initiale et nom, colonne « Q.N » (points gagnés à la dernière question jouée, « +P » si P > 0, « — » sinon), score cumulé « X pts » (milliers séparés) et temps cumulé *(réécrit le 2026-12-15, #278)* | Données issues de `GameStateService.state().ranking`, de `questionIndex` et de `questionDetails` (rapprochement par `participant_name`, comme le tableau des résultats) ; nom et total du quiz : la lecture du quiz faite par `Play`. Nom inconnu : pas de sous-titre ; total inconnu : « Après N questions » seul, sans « sur M » ni questions restantes (les deux viennent de la même lecture du quiz, échouée ou en cours ; choix d'Olivier du 2026-12-15, #278). « Q.N en cours », la ligne « bN · Couleur » et la phrase « Le chronomètre … continue » de la maquette sont écartées. Barre du podium, couleurs des rangs 1 à 3 et animation d'entrée des lignes reprises |
| CA-39 | **Retiré du code le 2026-12-18 (#312).** **Remplacé par CA-85 (2026-12-17, #308).** La fermeture de l'overlay appelle `GameStateService.dismissRanking()` : bouton « Fermer » de la barre, touche Échap, ou grand bouton « Retour au pilotage » (icône `arrow-left`) en pied *(précisé le 2026-12-15, #278)* | Signal `ranking` remis à `null` — overlay démonté |
| CA-40 | Si le serveur retourne `error { code: 'INVALID_STATE' }` : toast discret « Classement indisponible dans cet état » | Pas d'overlay affiché (inchangé ; code déjà traité par `hubErrors$`) |

---

### Résultats finaux — `GameResultsComponent`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-41 | Accessible depuis `/pilot/results` (fin de partie directe) et `/games/:id/results` (historique) | Même composant — source de données différente selon le contexte. Part `/pilot/results` : classement et détail par question issus de la partie en direct (CA-42, CA-45). Part historique (**livrée par la décision #322, 2026-12-22**) : classement et détail par question relus du hub (CA-43) ; l'écran ne lit alors rien de la partie en mémoire |
| CA-42 | En fin de partie directe : classement issu de `game_completed`, conservé dans `GameStateService`, et détail par question issu des `question_result_summary` reçus pendant la partie, conservé dans `GameStateService` (décision #256) | Pas d'appel REST si la session était active. Le détail ne vit qu'en mémoire : après un rechargement de `/pilot/results` ou une ouverture par `game_state_sync COMPLETED`, podium et classement s'affichent sans détail (CA-45) |
| CA-43 | En consultation historique (`/games/:id/results`) : `GET /api/v1/games/:id/results` est appelé | Données issues de la base de données serveur. **Précisé par la décision #322** : le hub ne donne que des `question_id` ; chaque question est lue (`GET /api/v1/questions/:id`) pour son titre, son type et, en MCQ, sa réponse attendue, et le tableau CA-45 est le même qu'en direct (MCQ : juste si la réponse est la réponse attendue — le hub range la **lettre** choisie (A à D), la lettre attendue est celle de la bonne réponse parmi les propositions de la question (décision #326) ; SPEED : gagnant = réponse `SPEED_WIN`). Un participant absent des réponses d'une question : « – ». **Partie `IN_ERROR` (2026-12-30, hub US-013 CA-17 à CA-20)** : le hub répond `200` avec `status: "IN_ERROR"`, seules les questions jouées sont listées (aucune : classement à zéro et pas de détail) ; l'écran est alors titré « Résultats partiels » (au lieu de « Résultats finaux ») et porte, sous le titre, la note « Partie interrompue par une erreur serveur : seules les questions jouées sont comptées. » Pendant la lecture, un statut « Chargement des résultats… » ; un échec du hub ou d'une question : l'alerte « Impossible de charger les résultats de la partie. », sans podium. Aucune mention de reprise (le hub donne toute la partie). Pas de route gardée : un rechargement rouvre l'écran |
| CA-44 | Le podium affiche les 3 premiers avec rang, nom, score final et temps cumulé | Médailles or / argent / bronze |
| CA-45 | Sous le classement, une section « Détail par question » affiche un tableau : une ligne par question jouée, une colonne par participant | **Lignes** : numéro (« Q1 », « Q2 »…, d'après `question_index` + 1) + titre reçu en direct (`question_title` / `question_open`) + pastille de type « MCQ » ou « SPEED » ; ordre croissant de `question_index`. **Colonnes** : participants dans l'ordre du classement final (comme le podium) ; cellule rapprochée du participant par `participant_name`. **Une entrée par `question_index`** : le dernier `question_result_summary` reçu l'emporte ; une question dont le résumé manque n'a pas de ligne, sans avertissement. **Cellule MCQ** (`results[]`) : vert si `correct`, rouge si incorrect, gris si `answer` est `null` (pas de réponse). **Cellule SPEED** : vert pour le gagnant (`winner.participant_name`), gris pour tous les autres ; `buzzers` n'est pas lu. **Contenu** : couleur + points gagnés, lisible sans la couleur seule : « +10 » (points > 0), « 0 », « – » (aucune donnée : pas de réponse en MCQ, participant absent des `results`) ; le cumul reste dans le classement. **Aucune ligne à afficher** : la section est masquée (ni titre ni texte). Après rechargement ou ouverture par sync `COMPLETED` : pas de détail, donc section masquée, ni message d'erreur ni texte d'état. **Partie reprise par « Voir » (décision #306)** : seules les questions jouées après la reprise ont une ligne ; si la reprise a eu lieu après au moins une question jouée (`question_index` du sync > 0), une ligne de texte sous le titre de la section dit « Partie reprise à la question N : le détail des questions précédentes n'est pas connu. », N = `question_index` du sync + 1 ; reprise avant la première question : aucune mention |
| CA-46 | Une question SPEED sans gagnant (`winner: null` dans `question_result_summary`) affiche des tirets (« – ») pour tous les participants | Conforme à l'asymétrie MCQ/SPEED. Reformulé pour les messages WebSocket : le CDC citait `answers: []`, forme REST de l'historique (hors périmètre). Un message SPEED dont `winner` n'est ni `null` ni un gagnant valide est ignoré sans changer l'état (#160, #172) : il n'ajoute aucune ligne |
| CA-47 | Le bouton "Nouvelle partie" navigue vers `/games/new` si aucune partie active | |

---

### Reconnexion WebSocket pendant le pilotage

| # | Critère | Résultat attendu |
|---|---|---|
| CA-48 | Si le WebSocket se reconnecte, `game_state_sync` est reçu avec le statut courant | `GameStateService.dispatch()` restaure l'état |
| CA-49 | *(Réécrit le 2027-01-02, décision #350.)* Le chrono repart des `remaining_seconds` du `game_state_sync` (question ouverte, MCQ comme SPEED), à la reprise (F5) comme à la resynchronisation (coupure) ; `0` sur une question ouverte vaut `timer_end` | Sans `remaining_seconds` numérique, le calcul d'origine reste : `time_limit` moins le temps écoulé depuis `started_at`, arrondi au supérieur, jamais sous zéro. Sans aucun des trois (question close), le temps déjà connu est gardé. Une jauge figée qui a déjà montré un temps prend celui du hub ; une jauge née figée reste « — » (CA-56) |
| CA-50 | Après restauration, l'affichage correspond exactement à l'état courant | L'orchestration de `PlayComponent` est pilotée par les signals — le rendu est automatiquement cohérent |

---

### En-tête et jauge de pilotage — `PilotHeader`, `Chrono` *(ajoutés le 2026-12-13, décision #272)*

| CA | Description |
|---|---|
| CA-51 | Pendant une question (statuts `QUESTION_TITLE`, `QUESTION_OPEN`, `QUESTION_BUZZED`, `QUESTION_CLOSED`), un en-tête de pilotage pleine largeur, au-dessus des colonnes joueurs et scène, affiche : le tag du type (« MCQ » ou « SPEED »), le tag du thème de la question, « Question N / M » et une pastille par question du quiz (questions jouées : pleines ; question en cours : pulsée en `QUESTION_TITLE` et `QUESTION_OPEN`, fixe en `QUESTION_BUZZED` et `QUESTION_CLOSED` ; à venir : grises), et à droite les points de la question sous la forme « +P ». En `OPEN` (avant ou entre deux questions), pas d'en-tête : l'écran est inchangé. Total du quiz inconnu : « — » seul à la place de « Question N / M » (décision #260), sans pastilles. |
| CA-52 | Le liseré haut de l'en-tête est violet pour une question MCQ, magenta pour une SPEED ; en `QUESTION_CLOSED` il est vert et un tag « Corrigée » s'ajoute après le tag du thème. |
| CA-53 | Le thème et les points sont ceux de la question en cours : `GET /api/v1/questions/:id` (id = `question_ids[question_index]` du quiz), puis `GET /api/v1/themes/:id` de son `theme_id`. Tant qu'une lecture est en cours ou si elle échoue, le tag du thème (ou les points) est absent ; la question reste jouable. Une valeur lue pour une question n'est jamais montrée pour la suivante. |
| CA-54 | Pendant une question, sous l'en-tête et pleine largeur, une jauge horizontale montre le temps : valeur restante « Rs », temps total « / Ls » (L = `time_limit`, ce qui remplit le CA-8) et une barre remplie à R / L. En décompte (`QUESTION_OPEN`) : icône `timer`, libellé « Temps restant pour voter » (MCQ) ou « Temps restant avant fin de question » (SPEED) ; le décompte suit les règles existantes (CA-11, CA-15, CA-23, CA-25, CA-30, CA-49) ; après `timer_end`, « 0s » et barre vide. |
| CA-55 | MCQ en `QUESTION_TITLE` (avant les choix) : la jauge est pleine, « Ls / Ls », avec le libellé « Temps restant pour voter », sans décompte. |
| CA-56 | `QUESTION_BUZZED` : la jauge se fige sur la valeur au buzz : icône `timer-off`, libellé « Chrono », badge « GELÉ AU BUZZ » (icône `pause`), valeur et barre ternes. `QUESTION_CLOSED` : même rendu figé sur la dernière valeur affichée avant la clôture, badge « VOTE CLÔTURÉ » (icône `lock`) pour une MCQ, « QUESTION CLOSE » pour une SPEED. Si aucune valeur n'a été affichée pour cette question (état restauré par `game_state_sync`, ou jauge remontée après un passage local par `OPEN` quand « Question suivante » est refusée par le hub, #135), la valeur est « — » et la barre vide. |

### Votants MCQ — `McqControl` *(ajoutés le 2026-12-13, décision #273)*

| CA | Description |
|---|---|
| CA-57 | **Remplacé par CA-74 et CA-78 (2026-12-17, #308).** MCQ, en `QUESTION_OPEN` et `QUESTION_CLOSED` : les 4 choix sont des cartes en grille 2×2 ; chaque carte montre la lettre, le texte du choix, le nombre de votes N avec « vote » (N = 0 ou 1) ou « votes » (N ≥ 2), une barre remplie à N / P (P = nombre de participants de la partie ; P = 0 : barre vide) et les pastilles des votants de ce choix : initiale, nom, temps de réponse (même format que la colonne des joueurs). Une carte sans votant est atténuée et affiche « Aucun joueur n'a choisi cette réponse ». En `QUESTION_OPEN`, la source est `player_answered` (mise à jour à chaque réponse, ordre d'arrivée) ; en `QUESTION_CLOSED`, ce sont les `results` de `question_result_summary` dont `answer` n'est pas `null`, par `time_ms` croissant. Chaque pastille de votant a une infobulle « Nom · temps » en `QUESTION_OPEN` ; en `QUESTION_CLOSED`, « Nom · temps · +P pts » pour un gagnant (P = son `points_earned`) et « Nom · temps · 0 pt » pour un perdant. |
| CA-58 | MCQ en `QUESTION_CLOSED` : la carte de la bonne réponse (`correct_answer`) est verte avec le bandeau « Réponse correcte » (icône `check`), les autres sont grisées (CA-18) ; chaque votant gagnant (`correct`) montre « +P » (P = son `points_earned`), chaque votant perdant une croix (icône `x`). `correct_answer` à `null` : aucune carte verte, tous les votants sont perdants. |
| CA-59 | **Remplacé par CA-77 et CA-78 (2026-12-17, #308).** MCQ en `QUESTION_OPEN` : au-dessus des choix, un bandeau « Progression du vote » affiche « N / M ont voté » (N et M du CA-13, « — » du CA-13b quand la liste est inconnue) et une barre remplie à N / M (vide quand M est « — » ou 0) ; à droite, « En attente : » suivi de l'initiale de chaque participant compté dans M qui n'a pas encore répondu (nom en infobulle). Personne en attente, ou M inconnu : la partie « En attente » est absente. |
| CA-60 | **Remplacé par CA-75 (2026-12-17, #308).** MCQ en `QUESTION_CLOSED` : au-dessus des choix, trois cartes. « Réponse correcte » : le texte du choix et « (Choix X) », sous-titre « Y joueurs sur T ont trouvé la bonne réponse » (Y = `results` `correct`, T = nombre de `results`) ; `correct_answer` à `null` : « — » sans « (Choix X) ». « Points distribués » : « +S pts » (S = somme des `points_earned`), sous-titre « Y × P pts = +S » quand les points de la question (CA-53) sont connus, absent sinon. « Taux de réussite » : « R % de bonnes réponses » (R = Y / T arrondi à l'entier, T = 0 : « — »), sous-titre « V ont voté · Y ont eu juste » (V = `results` dont `answer` n'est pas `null`). Sous les choix, une section « Non-votants » liste les `results` dont `answer` est `null` (initiale, nom, « 0 pt ») avec « K joueur(s) n'ont pas voté à temps » ; K = 0 : section absente. Les phrases s'accordent au singulier quand le nombre est inférieur à 2 : « 1 joueur sur T a trouvé la bonne réponse » (« Y joueurs sur T ont trouvé… » sinon), « 1 joueur n'a pas voté à temps » (« K joueurs n'ont pas voté à temps » sinon). |
| CA-61 | **Précisé le 2026-12-17 (#308)** : « Afficher le classement » devient « Classement aux buzzers » (CA-85) ; titre et bandeaux dans la bande question (CA-72). MCQ (`QUESTION_TITLE`, `QUESTION_OPEN`, `QUESTION_CLOSED`) : le titre de la question est une ligne compacte au-dessus des choix, suivie d'un bandeau « Vote en cours » en `QUESTION_OPEN` et « Correction » (icône `check-circle`) en `QUESTION_CLOSED` (aucun bandeau en `QUESTION_TITLE`). Les boutons de commande MCQ (« Afficher les choix », « Corriger », « Question suivante ») et « Classement aux buzzers » sont dans les actions, à droite d'un pied en bas de la scène ; « Abandonner la partie » est à gauche du pied, après le résumé, loin des commandes (décision #319) ; libellés et règles inchangés (CA-9, CA-10, CA-14 à CA-17, CA-21, CA-35, CA-36) ; à gauche du pied : « N / M ont voté » en `QUESTION_OPEN`, « G gagnant(s) · +S pts distribués » en `QUESTION_CLOSED` (G = Y du CA-60), rien en `QUESTION_TITLE`. SPEED et `OPEN` : placement des boutons inchangé. En `QUESTION_CLOSED`, le texte de gauche du pied est « G gagnant · +S pts distribués » (G < 2) ou « G gagnants · … », suivi de « · Prêt à enchaîner sur la question N » (N = numéro de la question en cours + 1) ; cette dernière partie est absente à la dernière question du quiz et quand le total du quiz est inconnu (décision #260). |
| CA-62 | Pendant le pilotage, la page a le cadre des maquettes (marges 18 × 28 px, largeur max 1400 px) et le fond ambiant contextuel du design system (§ 4) selon le type et l'état de la question. |

### Spotlight SPEED et bandeau des joueurs — `SpeedControl`, `PlayerList` *(ajoutés le 2026-12-13, décision #274)*

| CA | Description |
|---|---|
| CA-63 | **Retiré du code le 2026-12-18 (#310).** **Remplacé par CA-71 (2026-12-17, #308).** Pendant le pilotage, aucune colonne latérale : la scène prend toute la largeur du cadre (CA-62). Sous la scène, un bandeau des joueurs pleine largeur en SPEED (`QUESTION_OPEN`, `QUESTION_BUZZED`, `QUESTION_CLOSED`) et en `OPEN` ; aucun bandeau en MCQ. Sous le bandeau (sous la scène en MCQ), le panneau des sons (US-ANG-005 CA-11 à CA-19), dans tous les états du pilotage. |
| CA-64 | **Retiré du code le 2026-12-18 (#310).** **Remplacé par CA-77 et CA-83 (2026-12-17, #308).** Chaque carte du bandeau, dans l'ordre des participants : avatar (initiale du nom), nom, score cumulé « X pts » (CA-20, CA-33), rang « #N » du dernier classement reçu (`ranking[].rank` de `question_result_summary`, absent avant la première correction) et, en SPEED `QUESTION_OPEN` / `QUESTION_BUZZED`, le statut du CA-27 / CA-30 (« Prêt », « Bloqué » ; le buzzeur, retiré du bandeau en `QUESTION_BUZZED` (CA-65), n'a pas de carte ; « — » si le buzzer n'est pas assigné et connecté, #167). |
| CA-65 | **Retiré du code le 2026-12-18 (#310).** **Remplacé par CA-77 et CA-79 (2026-12-17, #308).** SPEED `QUESTION_OPEN` : bandeau « Joueurs prêts à buzzer » avec « N / M armés » (M = participants connectés, N = ceux qui sont « Prêt ») et grandes cartes. `QUESTION_BUZZED` : bandeau « Joueurs verrouillés » avec « N / M dans l'attente » (M = participants connectés hors buzzeur, N = ceux d'entre eux non invalidés), cartes compactes atténuées, sans le buzzeur. Liste des buzzers inconnue (règle du CA-13b) : M s'écrit « — » (« N / — armés », « N / — dans l'attente »). `QUESTION_CLOSED` et `OPEN` : bandeau « Joueurs », cartes compactes, sans compteur. |
| CA-66 | **Remplacé par CA-76 (2026-12-17, #308).** SPEED `QUESTION_OPEN` : la question est une carte centrée : bandeau d'état « En attente du premier buzz » (« En attente d'un buzz » après une invalidation), titre en grand ; aucune image. Dessous, le panneau « Formulations à accepter » avec la seule « Réponse principale » (réponse attendue visible dès l'ouverture, décision #138), sans « Valider » ni « Invalider » (CA-24). |
| CA-67 | **Remplacé par CA-76 et CA-79 (2026-12-17, #308).** SPEED `QUESTION_BUZZED` : la question est une ligne compacte avec le bandeau « Buzz reçu » ; dessous, à gauche, le spotlight : « A buzzé en premier » (« A buzzé » après une invalidation), rang « #N » (CA-64), grand avatar, nom (CA-26), « Score actuel : X pts » et « · Gain potentiel : +P pts » (P = points de la question, CA-53 ; absent si inconnus), et le hint du CA-31 ; à droite, le panneau « Formulations à accepter » : « Réponse principale » (réponse attendue, absente tant qu'inconnue), « Invalider » et « Valider » (règles CA-24, CA-28, CA-29 inchangées). |
| CA-68 | **Remplacé par CA-76 et CA-79 (2026-12-17, #308).** SPEED `QUESTION_CLOSED` : même disposition que le CA-67 avec le bandeau « Question close » : le spotlight montre « A gagné », le nom du gagnant et « +P points » (CA-32), ou « Aucun gagnant » ; le panneau de droite montre la réponse principale, sans « Valider » ni « Invalider ». |
| CA-69 | **Précisé le 2026-12-17 (#308)** : « Afficher le classement » devient « Classement aux buzzers » (CA-85) ; en `QUESTION_BUZZED`, « Nom a buzzé · en attente de validation orale par le maître de jeu ». SPEED : pied d'actions fixe comme en MCQ (CA-61) avec « Classement aux buzzers » et, en `QUESTION_CLOSED`, « Question suivante » (CA-34) à droite (règles CA-35, CA-36) ; à gauche, le résumé puis « Abandonner la partie » (décision #319) : « N / M armés » en `QUESTION_OPEN` (N, M du CA-65), « Nom a buzzé · En attente de validation orale par le maître de jeu » en `QUESTION_BUZZED`, « Gagnant : Nom · +P pts » ou « Aucun gagnant » en `QUESTION_CLOSED`. `OPEN` : placement des boutons inchangé. |

### Couleurs des buzzers — `PlayerList`, `McqPlayerPill`, `McqControl`, `SpeedSpotlight` *(ajouté le 2026-12-14, décision #275)*

| CA | Description |
|---|---|
| CA-70 | **Précisé le 2026-12-17 (#308)** : les couleurs passent aux tuiles de la table (CA-77 à CA-80) et aux avatars du classement permanent (CA-83) ; bandeau, pastilles de votants, spotlight et classement plein écran n'existent plus. Pendant le pilotage, le participant d'ordre N (`order`, `participant_order`) prend la couleur du buzzer N du design system (`--buzzer-N`, « Couleurs des 10 buzzers » ; le N-ième participant a le N-ième buzzer, US-ANG-007 CA-9), comme les maquettes `quiz-buzzer-pilotage-speed-open.html`, `-speed-buzzed.html`, `-mcq-open.html` et `-mcq-closed.html` : sur chaque carte du bandeau des joueurs (CA-64), liseré du haut, bordure et pastille « Prêt » des grandes cartes, avatar en dégradé de la couleur avec halo et respiration colorée ; sur chaque pastille de votant MCQ (CA-57), bordure, mini-avatar et, pendant le vote seulement, ombre au survol (avec un soulèvement de 1 px) ; une fois la MCQ corrigée, aucune pastille ne réagit au survol ; sur chaque pastille de non-votant (CA-60), le mini-avatar (bordure pointillée neutre) ; sur chaque avatar « En attente » (CA-59) ; dans le spotlight SPEED en `QUESTION_BUZZED` (CA-67), fond (ses deux dégradés), cadre, halo, sourcil, avatar et nom du buzzeur ; en `QUESTION_BUZZED`, le premier dégradé du fond ambiant de la page (CA-62, design system § 4 « SPEED après buzz ») et l'icône `zap` du résumé du pied d'actions (CA-69) prennent aussi la couleur du buzzeur, les autres blocs de la page gardant leurs propres couleurs ; en `QUESTION_CLOSED` (CA-68), l'avatar du gagnant (`winner.participant_order`), le cadre restant vert (gagnant) ou gris (personne). Les variantes gagnant et perdant des pastilles (CA-58) gardent leur bordure verte ou grise. Un participant sans buzzer de 1 à 10 garde les couleurs neutres. Dans le classement intermédiaire (CA-38), l'avatar de chaque ligne prend la couleur du buzzer `participant_order` de la ligne (fond uni et halo, comme `.ranking-avatar` de la maquette), neutre sans `participant_order` de 1 à 10 *(précisé le 2026-12-15, #278)*. Les résultats finaux ne sont pas colorés (`game_completed` ne donne pas `participant_order`). |

### Pilotage en trois zones — table vue de dessus et classement permanent *(ajoutés le 2026-12-17, décision #308)*

> Cible visuelle : [`docs/quiz-buzzer-pilotage.html`](../quiz-buzzer-pilotage.html) (états « MCQ · vote en cours », « MCQ · corrigée », « SPEED · en attente du buzz », « SPEED · buzz reçu », mode « Déplacer », textes au maximum du hub). Elle remplace, pour la disposition, les maquettes `quiz-buzzer-pilotage-mcq-open.html`, `-mcq-closed.html`, `-speed-open.html`, `-speed-buzzed.html` et `-ranking.html`. Les CA marqués « Remplacé par … (#308) » ci-dessus restent jusqu'à la session de code qui les retire.

| CA | Description |
|---|---|
| CA-71 | Pendant le pilotage, l'écran tient à 1440 × 900 sans défilement, en trois zones sous la topbar : (1) une **bande question** pleine largeur en haut ; (2) dessous, à gauche, la **table vue de dessus** (CA-77 à CA-82), qui prend toute la hauteur restante ; (3) à droite, une colonne de 340 px avec le **classement** (CA-83) en haut et le **panneau des sons** (US-ANG-005 CA-11 à CA-19) dessous. Le pied d'actions fixe reste en bas (CA-61, CA-69). Le bandeau des joueurs (CA-63 à CA-65) et le spotlight SPEED (CA-67, CA-68) n'existent plus. Le cadre de page reste celui du CA-62. |
| CA-72 | La bande question regroupe sur une ligne l'en-tête (CA-51 à CA-53 : tags, « Question N / M », pastilles, à gauche) et la jauge (CA-54 à CA-56 : libellé, badge figé, « Rs / Ls » puis « +P », à droite), avec la barre du temps dessous. Viennent ensuite la ligne de la question (image, titre, bandeau d'état du CA-61 ou du CA-76) puis le contenu propre au type : propositions MCQ (CA-74, CA-75) ou réponse SPEED (CA-76). En `OPEN` (avant ou entre deux questions), pas de bande : la table et le classement restent affichés. |
| CA-73 | **Aucun texte tronqué** : le titre de la question (jusqu'à 250 caractères), le texte des propositions (jusqu'à 40) et la réponse attendue passent à la ligne, jamais de « … ». Le titre passe de 20 à 18 px au-delà d'environ 120 caractères ; une proposition tient sur deux lignes au plus. La hauteur prise par ces lignes est retirée à la table (CA-82 garde les positions en proportion). |
| CA-74 | MCQ, en `QUESTION_OPEN` et `QUESTION_CLOSED` : les 4 propositions sont une **rangée de 4 cartes compactes** : lettre, texte, nombre de votes N avec « vote » (N < 2) ou « votes », et une barre en pied remplie à N / P (P = participants). Aucune pastille de votant : qui a voté quoi est sur la table (CA-78). Une carte sans vote est atténuée, sans le message « Aucun joueur n'a choisi cette réponse » (lettre et texte gardés ; précisé le 2026-12-17, #309). En `QUESTION_CLOSED`, la bonne réponse (`correct_answer`) est verte, coche à la place de la lettre, jamais atténuée même sans vote, les autres atténuées ; `correct_answer` à `null` : aucune carte verte. Sources inchangées (CA-57). |
| CA-75 | MCQ en `QUESTION_CLOSED`, sous les propositions : **une ligne de statistiques** « Réponse : Texte (X) · Y / T justes · +S pts distribués (Y × P) · R % de réussite · K sans vote » (Y, T, S, R comme au CA-60 ; « (Y × P) » absent si les points sont inconnus ; « K sans vote » absent si K = 0 ; `correct_answer` à `null` : « Réponse : — »). Les trois cartes et la section « Non-votants » du CA-60 sont retirées. |
| CA-76 | SPEED : sous la ligne de la question, une carte **« Réponse attendue »** montre la réponse principale (absente tant qu'inconnue, CA-66). `QUESTION_OPEN` : bandeau « En attente du buzz » (« En attente d'un buzz » après une invalidation), et la carte porte « Valider / Invalider apparaissent au premier buzz » ; `QUESTION_BUZZED` : bandeau « Buzz reçu · Nom », la carte porte « Nom répond à voix haute » et, à sa droite, les grands boutons « Invalider » et « Valider » (règles CA-24, CA-28, CA-29) ; `QUESTION_CLOSED` : bandeau « Question close », réponse seule. |
| CA-77 | **Table vue de dessus** : un panneau « Table · vue de dessus » avec, en tête, un compteur d'état (« N / M ont voté », « Y justes · F faux · K sans vote », « N / M prêts », « Nom a la main · B bloqués ») et le bouton « Déplacer » (CA-81). Le plan est une zone libre à fond pointillé (grille de 20 px), sans table dessinée. Chaque participant y est une **tuile** : avatar à l'initiale dans la couleur de son buzzer (CA-70), nom, ligne d'état. Une légende des états visibles est en bas à gauche. **Précisé le 2026-12-18 (#310)**, états que ni les CA ni la maquette ne décrivent, version minimale (choix d'Olivier) : en `OPEN` (avant ou entre deux questions), tuiles neutres (avatar à la couleur, nom, sans ligne d'état), sans compteur ; MCQ `QUESTION_TITLE` : tuiles « En attente » (CA-78), sans compteur ; SPEED `QUESTION_CLOSED` : compteur « Gagnant : Nom » ou « Aucun gagnant ». **Précisé le 2026-12-18 (revue de #310)** (choix d'Olivier) : les mots du compteur s'accordent au singulier quand le nombre est inférieur à 2, comme « vote / votes » du CA-74 : « 0 juste », « 1 juste », « 2 justes » ; « 0 bloqué », « 1 bloqué », « 2 bloqués » ; « faux » et « sans vote » sont invariables. |
| CA-78 | Tuiles en MCQ. `QUESTION_TITLE` et `QUESTION_OPEN` sans réponse : tuile atténuée, « En attente » à point pulsé. Dès son `player_answered` : la tuile **s'allume** à sa couleur avec une onde, affiche le temps de réponse et un badge portant la **lettre choisie**. `QUESTION_CLOSED` (source `results`) : juste = halo vert, badge vert, « +P pts · temps » ; faux = teinte rouge, badge rouge, « 0 pt · temps » ; sans réponse (`answer` à `null`) = atténuée, « Pas voté ». |
| CA-79 | Tuiles en SPEED. `QUESTION_OPEN` : « Prêt » (CA-27). `QUESTION_BUZZED` : le buzzeur (`buzz_locked`) est **mis en avant à sa place** : tuile agrandie et pulsée à sa couleur, étiquette « A buzzé », nom en grand, rang « #N » (dernier classement, absent avant la première correction), « Score X pts » et « Gain potentiel +P pts » (absent si les points sont inconnus) ; les autres sont atténués, « Bloqué » (un participant invalidé : « Invalidé »). `QUESTION_CLOSED` : le gagnant a le halo vert et « +P pts », les autres sont neutres. Le temps du buzz n'est pas affiché (`buzz_locked` ne le donne pas). **Précisé le 2026-12-18 (#310)** (choix d'Olivier) : un participant invalidé montre « Invalidé », tuile atténuée, du moment de l'invalidation jusqu'à la fin de la question (en `QUESTION_BUZZED` comme en `QUESTION_OPEN` après la reprise du chrono) ; il ne compte pas dans « N / M prêts ». |
| CA-80 | Un participant dont le buzzer est déconnecté (ou non assigné, #167) garde sa place : tuile transparente à **bordure pointillée**, icône `wifi-off`, « Déconnecté » ; elle reprend son état normal à la reconnexion. Dans le classement, sa ligne porte la même icône (dans tous les états, #312). **Précisé le 2026-12-18 (revue de #310)** (choix d'Olivier) : tant que la liste des buzzers est inconnue (règle du CA-13b : `!buzzersKnown() \|\| !isConnected()`), aucune tuile n'est « Déconnecté » : chacune prend son état comme si son buzzer était connecté (en `OPEN` neutre, en MCQ l'état du vote, en SPEED son état : « Prêt », « Bloqué », « Invalidé »…) ; « Déconnecté » revient avec la liste. |
| CA-81 | **Glisser les buzzers** : le plan est verrouillé par défaut. Le bouton « Déplacer » (icône `lock`) le déverrouille : grille accentuée, cadre pointillé, bandeau « Glissez chaque buzzer à la place de son joueur · gardé dans ce navigateur », poignée sur chaque tuile, badges masqués ; le bouton devient « Terminer » (icône `check`). Une tuile se glisse à la souris, aimantée sur 10 px, sans sortir du plan. Le mode est possible dans tous les états ; il n'envoie rien au hub. **Précisé le 2026-12-18 (#313)**, constat reporté d'office : le glisser appartient au pointeur qui a saisi la tuile (un second pointeur est ignoré) ; une interruption du geste par le système (`pointercancel`) vaut lâcher ; une tuile lâchée sans avoir quitté le carré d'aimant de sa saisie ne garde aucune disposition. |
| CA-82 | **Disposition gardée dans le navigateur, par buzzer** (`localStorage`) : une position par numéro de buzzer (N = ordre du participant), en proportion de la largeur et de la hauteur du plan, ce qui la garde au rechargement, aux parties suivantes et quand la hauteur du plan change (CA-73). Sans position gardée, les tuiles sont posées en ovale dans l'ordre des participants, la première en haut. **Précisé le 2026-12-18 (#311)**, constat reporté d'office : une valeur gardée illisible ou mal formée (JSON invalide, autre chose qu'un objet de positions `x`, `y` numériques, ou un stockage qui ne se lit pas) est ignorée en entier, sans erreur : les tuiles sont posées en ovale par défaut. Au premier lâcher, toutes les tuiles du plan sont gardées à leur place du moment ; un buzzer sans position gardée prend sa place sur l'ovale à son rang (choix 2 de la session) ; les positions des buzzers absents de la partie sont conservées. **Précisé le 2026-12-18 (#313)** : un stockage qui refuse l'écriture est ignoré sans bruit, la disposition vaut pour la visite. |
| CA-83 | **Classement permanent**, visible dans tous les états du pilotage : titre « Classement », méta « après la question N » (« avant la première question » sans correction), une ligne par participant : rang (1 à 3 en or, argent, bronze), avatar à la couleur du buzzer, nom, icône d'état en direct, score « X pts », évolution « ▲k », « ▼k » ou « = » ; temps cumulé (`total_time_ms`) en infobulle. Pied : « Scores mis à jour à la correction ». Les dix lignes tiennent sans défilement. **Précisé le 2026-12-18 (#312)** (choix d'Olivier B, C et lectures annoncées) : or, argent, bronze selon la valeur du rang du hub (deux ex æquo à 1 : deux en or), pas la place de la ligne ; un nom long (50 caractères au plus) tient sur une ligne, coupé par « … », le nom entier dans l'infobulle de la ligne (« Nom · temps cumulé X s » avec un classement du hub, le nom seul sans) ; le pied est « Scores mis à jour à la correction » seul dans tous les états (« ▲▼ depuis QN » et « Survol : temps cumulé » de la maquette écartés) ; la méta est « à la reprise de la partie » pour une partie reprise (CA-84). **Choix d'Olivier du 2026-12-18 (revue de #312, E et G)** : avant la première correction, le rang est « — », sans podium, comme la reprise (CA-84) ; les lignes se resserrent sous 30 px comme celles de la maquette quand la bande question est haute, jamais sous 22 px (la hauteur de l'avatar), sans défilement, jusqu'à l'état le plus haut (MCQ corrigée, titre et propositions au maximum du hub, ligne de statistiques). |
| CA-84 | Source du classement : le `ranking[]` du dernier `question_result_summary` (ordre, rang, score, temps), rapproché des participants par nom pour la couleur ; avant la première correction, les participants dans leur ordre, à 0 pt, évolution « = », sans rang (« — », pas de podium : choix d'Olivier du 2026-12-18, revue de #312, E). **Aucun score provisoire n'est calculé par Angular** : pendant le chrono, seuls changent l'icône d'état (MCQ : `check-circle-2` a répondu, `hourglass` en attente ; SPEED : `circle-dot` prêt, `zap` buzzeur (ligne surlignée), `lock` bloqué). L'évolution est le gain de places depuis le résumé précédent (« = » au premier). En `QUESTION_CLOSED`, chaque gagnant a sa ligne en vert et « +P » devant son score. **Précisé le 2026-12-18 (#312)** (choix d'Olivier A et lectures annoncées) : l'évolution est le rang précédent moins le rang actuel du hub ; l'icône d'état n'existe que pendant une question (MCQ `QUESTION_TITLE` : `hourglass` ; MCQ `QUESTION_OPEN` : `check-circle-2` / `hourglass` ; SPEED `QUESTION_OPEN` et `QUESTION_BUZZED` : `circle-dot`, `zap`, `lock`, un participant invalidé en `lock` comme « bloqué »), aucune en `OPEN` et en `QUESTION_CLOSED`, sauf `wifi-off` (CA-80) ; avant la première correction, pas d'infobulle de temps. **Partie `OPEN` reprise** (`game_state_sync`, au moins une question jouée) sans `question_result_summary` reçu : les scores du hub (`participants[].cumulative_score` du sync), triés par score décroissant puis par ordre du participant, sans rang (« — », pas de podium), évolution « = », sans infobulle de temps, méta « à la reprise de la partie », jusqu'à la prochaine correction ou au prochain `intermediate_ranking`. |
| CA-85 | Le bouton « Afficher le classement » devient **« Classement aux buzzers »** (icône `bar-chart-3`), mêmes règles de visibilité et d'envoi (CA-35, CA-36, CA-40). À la réception d'`intermediate_ranking`, rien ne s'ouvre dans l'application : le classement de droite est mis à jour depuis ce message et clignote brièvement. L'écran plein du CA-3 et des CA-37 à CA-39 est retiré. **Précisé le 2026-12-18 (#312)** (choix d'Olivier D) : `intermediate_ranking` met à jour lignes, rangs, scores, temps (et l'ordre du participant s'il est donné) et le méta « après la question N », mais pas l'évolution, qui compare toujours les deux derniers `question_result_summary` ; sans résumé reçu (reprise), il donne rangs et temps, évolution « = ». Clignotement (choix d'Olivier du 2026-12-18, revue de #312, F) : deux éclats de l'accent en 1,2 s sur tout le panneau, à chaque message. |

### Image et son avant une question *(ajoutés le 2026-12-23, décision #323)*

> La maquette `quiz-buzzer-pilotage.html` ne montre pas l'état `OPEN` : les boutons reprennent `btn-secondary`, à droite de « Déclencher la question ». Contrat du hub : US-016 CA-41 à CA-48.

| CA | Critère | Détail |
|---|---|---|
| CA-86 | En `OPEN` (avant la première question ou entre deux questions), « Montrer l'image » (icône `image`) et « Jouer le son » (icône `music`) sont proposés à côté de « Déclencher la question », chacun **seulement si la question à venir a ce média** | Question à venir : la première, ou celle qui suit la dernière jouée. Ses médias (`image_path`, `audio_path`) sont lus par `GET /api/v1/questions/:id` à l'entrée en `OPEN` ; lecture en cours, en échec, quiz inconnu ou plus de question : aucun bouton, la partie reste jouable. Absents pendant une question : le hub refuse hors `OPEN` |
| CA-87 | Un clic envoie `{ type: 'trigger_media', media: 'image' }` (ou `'sound'`). À la réception de `question_media`, le bouton devient « Image envoyée » (ou « Son envoyé ») avec une coche (icône `check`) et **reste cliquable** pour renvoyer | Le clic seul ne change rien : c'est le hub qui confirme. Aucune attente : « Déclencher la question » reste actif. Une fois la question demandée, les deux boutons sont désactivés. La confirmation est oubliée quand une question commence |
| CA-88 | `error { code: 'MEDIA_NOT_FOUND' }` (média retiré depuis la lecture) : toast « La question n'a plus ce média », et la question est relue : le bouton du média perdu disparaît, l'autre reste | Ce refus répond au média seul : « Déclencher la question » en attente le reste. Les autres refus gardent leur texte (CA-17, décision #139) |
| CA-89 | Le hub envoie `timer_tick { remaining_seconds }` à l'admin toutes les 5 s tant qu'une question décompte (hub US-011 CA-11, décision hub #285) : le premier tick part 5 s après `question_choices`, `question_open` ou `buzz_unlocked`, aucun n'est envoyé à 0. En `QUESTION_OPEN`, `remainingSeconds` prend la valeur du tick et la jauge (CA-54) repart de cette valeur : elle l'affiche aussitôt, puis compte à partir de là. Hors `QUESTION_OPEN` (`QUESTION_TITLE`, `QUESTION_BUZZED`, `QUESTION_CLOSED`, partie non en question), le tick est ignoré : le temps figé au buzz et à la clôture ne change pas (CA-56). Un tick sans `remaining_seconds` numérique est ignoré. `remainingSeconds` est remis à `null` au début de chaque question | `GameStateService` (`timer_tick`, même garde de forme que `buzz_unlocked`) ; `Chrono` relance son décompte à chaque nouvelle valeur de `seconds`. Le tick peut ramener l'affichage en arrière ou l'avancer d'une seconde : il corrige la dérive, c'est son rôle. Choix d'Olivier du 2026-12-25 (carte) : ignorer le tick hors `QUESTION_OPEN` |
| CA-90 | Sans connexion (`isConnected()` faux : coupure, reconnexion en cours), aucune commande du pilotage ne part : « Déclencher la question », l'annonce d'un média, les commandes de la question, « Question suivante », « Classement aux buzzers », les deux sons système et « Envoyer » (jingle) sont désactivés, et se réactivent au retour de la connexion. Une commande partie juste avant la coupure ne laisse pas l'attente (CA-10) ouverte : elle retombe à la coupure. `WebSocketService.send` renvoie vrai seulement si le message est parti sur une socket ouverte ; sinon rien ne change à l'écran (pas d'attente, « Question suivante » ne ramène pas la page en `OPEN`) et aucun toast n'est affiché | Rouvre en partie #142 : la coupure ne change plus « rien » à l'écran, elle l'inerte. Aucun message ni accusé de réception ajouté (décision #337) |
| CA-91 | **Ajouté le 2026-12-30 (décision #344).** Le hub envoie `game_abandoned { game_id }` à l'admin quand une partie démarrée et non terminée (`OPEN`, `QUESTION_*`) est supprimée (hub US-010 CA-70, hub #458). Si `game_id` est celui de la partie pilotée, l'état de la partie est remis à zéro (`reset()`), un toast « La partie a été abandonnée » (`info`) s'affiche et l'application rentre au dashboard, comme à l'abandon du pilotage (CA-21, #146). Un `game_id` d'une autre partie, absent ou non textuel, une partie `PENDING`, `COMPLETED` ou `IN_ERROR`, ou aucune partie pilotée : message ignoré. **Abandon lancé par ce maître de jeu** : tant que son `DELETE` est en cours (`GameCancellation.deleting`), le message que le hub lui renvoie est ignoré ; seul « Partie annulée » s'affiche (CA-21). **Confirmation d'abandon ouverte** quand le message arrive : elle est fermée (réponse « refus », aucun `DELETE` envoyé), le maître de jeu ne peut plus confirmer une suppression déjà faite. La réaction (toast, sortie) est celle de `/pilot/play` ; le service remet l'état à zéro quelle que soit la page | Choix d'Olivier (cartes du 2026-12-30). Prouvé en jsdom (`game-state.abandoned.spec.ts`, `play.spec.ts`) et contre le vrai hub (`e2e/game-abandoned.spec.ts`) ; aucun smoke. Le message n'est pas rejoué à une reconnexion (hub CA-70) : un maître déconnecté au moment de la suppression le découvre à la resynchronisation (#187) |
| CA-92 | **Ajouté le 2026-12-31 (décision #346).** Quand la partie a été reprise au rechargement (US-ANG-001 CA-36) en `QUESTION_*`, l'état ne connaît ni le type, ni le titre, ni les propositions de la question : `Play` relit la question du quiz à `question_ids[question_index]` (`QuestionService.read`) et `GameStateService.describeQuestion` les pose, sans rien remplacer de ce que le hub a annoncé depuis le rechargement ; le temps du hub (`time_limit`) l'emporte sur celui de la question lue. Les propositions d'une MCQ ne sont posées que si elles sont déjà montrées (`QUESTION_OPEN`, `QUESTION_CLOSED`) ; `question_choices` les apporte sinon. Un échec de lecture affiche le toast « La question n'a pas pu être relue » et laisse la partie jouable. **Repris du sync depuis la décision #350** : les votes et `all_answered`, le buzzeur et les invalidés d'une SPEED, la correction d'une question close (CA-93) | Aucune question relue entre deux questions (`OPEN`) ni quand le type est connu. Prouvé : `play.reload.spec.ts`, `game-state.describe-question.spec.ts`, e2e `pilot-reload.spec.ts` |
| CA-93 | **Ajouté le 2027-01-02 (décision #350).** À la reprise comme à la resynchronisation, l'avancement de la question vient du `game_state_sync` (hub US-019 CA-55 à CA-57) : `player_answers` remplace les votes reçus, `all_answered` dit si « Corriger » est permis ; `buzz_holder` donne le buzzeur (`null` : personne) et `invalidated_orders` les invalidés ; `question_result_summary` corrige la question comme le message du même nom (résultats, scores, rangs, classement de droite, détail de CA-45 une fois le titre connu). Une correction déjà reçue n'est pas rejouée : les places gagnées (CA-84) restent affichées. Un champ absent ou mal typé est ignoré seul, le reste du sync s'applique. Si le hub est à une autre question que l'écran, ou a montré les propositions d'une MCQ pendant la coupure, la question de l'écran est oubliée et relue comme au CA-92 | Prouvé : `game-state.progress.spec.ts`, `play.reload.spec.ts`, `hub-protocol.spec.ts`, e2e `pilot-reload.spec.ts` (MCQ et SPEED) et `pilot-resync.spec.ts` |

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code.

### Architecture des composants de pilotage

```
PlayComponent                          ← orchestrateur, seul à appeler ws.send()
  ├── PilotHeader (+ Chrono projeté)   ← carte de tête de la bande question : en-tête et jauge sur une ligne, barre du temps dessous (CA-51 à CA-56, CA-72), lecture seule
  ├── McqControlComponent              ← émetteur via @Output() ; part MCQ de la bande (ligne de la question, cartes compactes, ligne de statistiques, CA-72 à CA-75) et pied d'actions (CA-61)
  │     └── QuestionLine, McqChoice    ← affichage pur (entrées seules)
  │     └── PilotFooter                ← pied d'actions fixe partagé avec la SPEED (CA-61, CA-69), contenu projeté
  ├── SpeedControlComponent            ← émetteur via @Output() ; part SPEED de la bande (ligne de la question, carte « Réponse attendue », Invalider / Valider, CA-76) et pied d'actions (CA-69)
  │     └── QuestionLine, PilotFooter  ← affichage (entrées seules)
  ├── MediaAnnouncement                ← en `OPEN`, un bouton par média de la question à venir (CA-86, CA-87) ; affichage et émetteur, entrées seules
  ├── PilotTable                       ← table vue de dessus sous la bande, à gauche, tous les états (CA-71, CA-77 à CA-82, couleurs CA-70) ; reçoit les points de la question ; mode « Déplacer » et glisser des tuiles (CA-81), rien envoyé au hub
  │     ├── TableSeat                  ← une tuile, affichage pur (entrées seules : la tuile, le plan déverrouillé) ; état de chaque tuile : `seatsOf` (`table-seats.ts`), compteur : `tableMetaOf` (`table-meta.ts`)
  │     └── KeptLayout                 ← disposition gardée dans `localStorage` par numéro de buzzer (CA-82, `LOCAL_STORAGE`) ; places, ovale et aimant : `seat-layout.ts`
  ├── RankingPanel                     ← classement permanent en haut de la colonne de droite, tous les états (CA-71, CA-83 à CA-85) ; lignes et méta : `rankingRowsOf`, `rankingMetaOf` (`ranking-rows.ts`) ; état en direct lu de `seatsOf` ; clignote à chaque `intermediate_ranking` ; rien envoyé au hub
  └── SoundPanelComponent              ← panneau « Son » de la colonne de droite (340 px), sous le classement, tous les états (CA-71)
```

**Contrat strict** : aucun sous-composant n'injecte `WebSocketService` directement. Toutes les actions remontent via `@Output()` vers `PlayComponent` qui appelle `ws.send()`.

### `PlayComponent` — squelette

```typescript
@Component({ template: `
  @if (gs.status() === 'QUESTION_TITLE' || gs.status() === 'QUESTION_OPEN'
       || gs.status() === 'QUESTION_CLOSED' || gs.status() === 'QUESTION_BUZZED') {
    @if (gs.state().questionType === 'MCQ') {
      <app-mcq-control
        (triggerChoices)="ws.send({ type: 'trigger_choices' })"
        (triggerCorrection)="ws.send({ type: 'trigger_correction' })"
        (triggerNext)="ws.send({ type: 'trigger_next_question' })" />
    } @else {
      <app-speed-control
        (validateAnswer)="ws.send({ type: 'validate_answer' })"
        (invalidateAnswer)="ws.send({ type: 'invalidate_answer' })"
        (triggerNext)="ws.send({ type: 'trigger_next_question' })" />
    }
  }

  @if (gs.status() === 'OPEN') {
    <button (click)="ws.send({ type: 'trigger_title' })">Déclencher la question</button>
  }

  <app-pilot-table [points]="points()" />

  <app-ranking-panel />

  <app-sound-panel
    (triggerSystemSound)="ws.send($event)"
    (playSound)="ws.send($event)"
    (triggerRanking)="ws.send({ type: 'trigger_intermediate_ranking' })" />
` })
export class PlayComponent {
  protected readonly gs = inject(GameStateService);
  protected readonly ws = inject(WebSocketService);

  constructor() {
    effect(() => {
      if (this.gs.status() === 'COMPLETED') {
        inject(Router).navigate(['/pilot/results']);
      }
    }, { injector: inject(Injector) });
  }
}
```

### Chronomètre local — calcul et resynchronisation

```typescript
startTimer(startedAt: string, timeLimit: number): void {
  const elapsed = (Date.now() - new Date(startedAt).getTime()) / 1000;
  this.remainingSeconds.set(Math.max(0, timeLimit - elapsed));
  this.timerInterval = setInterval(() => {
    this.remainingSeconds.update(r => Math.max(0, r - 1));
  }, 1000);
}

onTimerTick(remaining: number): void {
  this.remainingSeconds.set(remaining);  // correction de la dérive locale
}

stopTimer(): void {
  if (this.timerInterval) {
    clearInterval(this.timerInterval);
    this.timerInterval = null;
  }
}
```

### `GameResultsComponent` — deux sources de données

```typescript
ngOnInit(): void {
  const id = this.route.snapshot.paramMap.get('id');
  if (!id) {
    // Fin de partie directe : classement et détail par question depuis GameStateService
    // (le détail est absent après un rechargement : section masquée, CA-45)
  } else {
    // Consultation historique : données depuis le serveur REST
    this.gameService.getResults(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(r => this.results.set(r));
  }
}
```

### Messages WebSocket envoyés

| Message | Déclencheur |
|---|---|
| `trigger_title` | Bouton « Déclencher la question » ou, avant la première question, « Lancer la première question » (état `OPEN`) |
| `trigger_media { media }` | Boutons « Montrer l'image » et « Jouer le son » (état `OPEN`, si la question à venir a ce média, CA-86) |
| `trigger_choices` | Bouton "Afficher les choix" (état `QUESTION_TITLE`, MCQ) |
| `trigger_correction` | Bouton "Corriger" (état `QUESTION_OPEN`, MCQ, `canCorrect()` true) |
| `trigger_next_question` | Bouton "Question suivante" (état `QUESTION_CLOSED`) |
| `validate_answer` | Bouton "Valider" (état `QUESTION_BUZZED`, SPEED) |
| `invalidate_answer` | Bouton "Invalider" (état `QUESTION_BUZZED`, SPEED) |
| `trigger_intermediate_ranking` | Bouton « Classement aux buzzers » (`QUESTION_CLOSED`, `OPEN` après une question jouée) |

### Messages WebSocket traités par `GameStateService.dispatch()`

| Message reçu | Mise à jour du signal |
|---|---|
| `question_title` | `status → QUESTION_TITLE`, `questionTitle`, `questionType: MCQ`, `timeLimit` |
| `question_choices` | `status → QUESTION_OPEN`, `choices`, `startedAt` |
| `question_open` | `status → QUESTION_OPEN`, `questionType: SPEED`, `questionTitle`, `startedAt`, `timeLimit` |
| `timer_tick` | `remainingSeconds` |
| `timer_end` | `timerEnded: true`, `remainingSeconds: 0` |
| `player_answered` | `playerAnswers` (ajout), `allAnswered` si tous ont répondu |
| `all_answered` | `allAnswered: true` |
| `buzz_locked` | `status → QUESTION_BUZZED`, `currentBuzzer` |
| `buzz_unlocked` | `status → QUESTION_OPEN`, `currentBuzzer: null`, `remainingSeconds` restauré |
| `question_result_summary` | `status → QUESTION_CLOSED`, `lastSummaryMcq` ou `lastSummarySpeed`, scores, rangs et évolution (`move`) des participants mis à jour, `standing` (classement de droite) ; en plus, une entrée du détail par question (CA-45) : `question_index` et titre pris dans l'état au moment de la réception (le message ne porte pas `question_index`), type selon la forme du message, `results[]` (MCQ) ou `winner` (SPEED) |
| `question_media` | `announcedMedia` (ajout, une fois par média ; vidé quand une question commence, CA-87) |
| `intermediate_ranking` | `standing` (classement de droite, sans toucher à l'évolution `move`), `rankingBroadcasts` + 1 (clignotement) |
| `game_state_sync { status: COMPLETED }` | `status → COMPLETED` → navigation via `effect()` |

### Endpoint consommé

| Appel | Endpoint | US serveur | Contexte |
|---|---|---|---|
| Résultats finaux (historique) | `GET /api/v1/games/:id/results` | US-013 | `GameResultsComponent` depuis `/games/:id/results` |

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Workflow MCQ complet (4 états, chrono local) | Affichage des médias image/audio des questions sur l'écran Angular (YAGNI) |
| Workflow SPEED complet (buzz, invalidation multiple, chrono suspendu) | Édition des questions en cours de partie |
| Classement permanent dans la colonne droite (CA-83) ; classement intermédiaire envoyé aux buzzers (CA-85) | Historique des classements intermédiaires |
| Résultats finaux (fin de partie directe ET consultation historique) | Export des résultats (YAGNI) |
| Reconnexion WebSocket transparente avec restauration de l'état et du chrono | |
| Gestion `IN_ERROR` avec banner bloquant | |
| Tests unitaires et d'intégration (couverture ≥ 70 %) | Déploiement / CI-CD |

---

## 🔍 Points de vigilance

### `trigger_title` — asymétrie MCQ vs SPEED

Angular envoie toujours `{ type: 'trigger_title' }` sans connaître le type de la question suivante. La réponse est soit `question_title` (MCQ) soit `question_open` (SPEED). `GameStateService.dispatch()` détecte le type depuis le message reçu et met à jour `questionType`. `PlayComponent` monte alors le bon sous-composant.

### Chrono local — source de dérive

Le chrono Angular décrémente localement toutes les secondes. `timer_tick` (toutes les 5 s côté serveur) corrige la dérive en réaffectant `remainingSeconds` directement. La décision d'expiration appartient toujours au serveur (`timer_end`).

### Idempotence des boutons d'action

Chaque bouton est désactivé immédiatement après le clic via un signal `isWaiting`. Il ne se réactive qu'à la réception du prochain message WebSocket attendu — évite les doubles envois.

### `GameResults` depuis `GameStateService` vs REST

En fin de partie directe, le détail par question est construit au fil de la partie à partir des `question_result_summary` reçus (décision #256, qui remplace #136 sur ce point) : une entrée par `question_index`, le dernier message l'emporte. Il n'y a pas de repli REST pour `/pilot/results` : si Angular a manqué des messages, les questions concernées n'ont pas de ligne ; si `game_completed` est manqué, le détail est perdu avec le classement (dette existante). Le détail ne survit pas à un rechargement ; l'historique `GET /api/v1/games/:id/results` (US-013 du hub) reste hors périmètre.

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions |
| [US-ANG-001 — Initialisation](US-ANG-001-init-session.md) | `GameStateService`, `WebSocketService` |
| [US-ANG-007 — Lobby](US-ANG-007-lobby.md) | Flux précédent |
| [US-011 — Workflow MCQ (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-011-mcq-question-workflow.md) | Protocole WebSocket MCQ complet |
| [US-012 — Workflow SPEED (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-012-speed-question-workflow.md) | Protocole WebSocket SPEED complet |
| [US-013 — Résultats finaux (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-013-game-results.md) | Endpoint `GET /api/v1/games/:id/results` |
| [US-014 — Classement intermédiaire (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-014-intermediate-ranking-display.md) | Message `trigger_intermediate_ranking` |

---

**Dernière mise à jour** : 2026-12-18 (`feat(pilot): keep the ranking visible beside the table`)
**Statut** : Partiellement implémentée par `feat(pilot): play an MCQ question from its title to its correction`, `feat(pilot): abandon a game in progress`, `feat(pilot): play a SPEED question from the buzz to the decision`, `feat(pilot): show the final ranking when the game completes`, `feat(pilot): show the intermediate ranking` `feat(pilot): launch the first question` et `fix(game): show the expected answers as unknown`. Livrés : CA-1, CA-2, CA-3, CA-4 (`PlayerList`, et `SoundPanel` depuis `feat(pilot): play the system sounds`, décision #226, complété des jingles par `feat(pilot): play a jingle on the buzzers`, décision #234), CA-5 (réécrit, décision #221 : « Lancer la première question » et résumé du quiz dans `Play`), CA-6 (réécrit), CA-8 à CA-10, CA-11 (réécrit), CA-12 à CA-20 (CA-13b : décision #265, non vu dans un navigateur), CA-21 (réécrit), CA-22 (réécrit), CA-23 à CA-30, CA-32 à CA-40 (CA-35 et CA-36 réécrits, décision #218 ; `RankingComponent` dans `src/app/features/pilot/ranking.ts`, `GameStateService.state().ranking` et `dismissRanking()`, décision #220), CA-41 (part `/pilot/results`), CA-42 (réécrit), CA-44 (réécrit), CA-45, CA-46 et CA-47, selon le jalon ; l'abandon (#137, hors CA) vient de la deuxième. Le code est dans `src/app/features/pilot/` (`Play`, `McqControl`, `SpeedControl`, `PlayerList`, `Chrono`), `src/app/features/games/game-results.ts` (`GameResults`, `/pilot/results`), `GameStateService` (`dispatch()` des messages MCQ, SPEED et `game_completed`, `canCorrect()`, `hubErrors$`), `completedGameGuard`, `QuizService.getById()` et `QuestionService.getById()` ; les routes `/pilot/play` (`activeGameGuard`) et `/pilot/results` (`completedGameGuard`) sont sous `Shell`. `/pilot/results` ouvert sans partie terminée mène au dashboard : le CDC n'en dit rien, constat reporté d'office (décision #173). Retiré : CA-31 (décision #276). Livrés le 2026-12-22 par `feat(games): show the results of a completed game` (décision #322, route `/games/:id/results`, `GameService.getResults`, `features/games/results-history.ts`, rendu non vu dans un navigateur) : CA-41 (part historique) et CA-43. CA-45 et CA-46 (réécrits par la décision #256, 2026-12-12) : l'accumulation du détail dans `GameStateService` (`state().questionDetails`) est livrée par `chore(games): accumulate the per-question detail of the results` (décision #257) ; le tableau « Détail par question » sur l'écran des résultats est livré par `feat(games): show the per-question detail on the final results` (décision #258) : CA-45 et CA-46 livrés, CA-41 et CA-42 (part `/pilot/results`) complets. Les textes et comportements que ce document ne fixe pas sont dans les décisions #156 à #176 et #256. CA-51 à CA-56 (en-tête et jauge, décision #272) sont livrés par `feat(pilot): align the header and gauge with the mockup` : `PilotHeader` (`src/app/features/pilot/pilot-header.ts`), `Chrono` devenu la jauge, tous deux montés par `Play` au-dessus des colonnes ; `ThemeService.getById()` ; `QuestionService.getById()` donne aussi `points` et `theme_id`. CA-57 à CA-62 (votants MCQ, décision #273) sont livrés par `feat(pilot): show the MCQ voters like the mockup` : `McqControl` porte la scène MCQ (ligne de question, progression du vote, cartes de choix, statistiques de correction, non-votants, pied d'actions) avec ses composants d'affichage `McqChoice`, `McqCorrectionStats`, `McqNonVoters` et `McqPlayerPill` ; `Play` y projette « Afficher le classement » et « Abandonner la partie » et porte le cadre et le fond ambiant (CA-62) ; rendu vu dans Chromium 1440 × 900 seulement. CA-63 à CA-69 (spotlight SPEED et bandeau des joueurs, décision #274 ; CA-4, CA-12, CA-19, CA-20, CA-24 et CA-33 réécrits) sont livrés par `feat(pilot): show the SPEED spotlight and the player strip like the mockup` : `SpeedControl` porte la scène SPEED (carte ou ligne de question, spotlight, panneau des formulations, pied d'actions) avec `SpeedSpotlight` et `SpeedAnswerPanel` ; `PilotFooter` est le pied partagé avec la MCQ ; `PlayerList` est le bandeau des joueurs (rang du dernier classement gardé par `GameStateService`) ; la liste des buzzers inconnue est lue une fois au pilotage (`injectBuzzersKnown`) ; rendu vu dans Chromium 1440 × 900 seulement. CA-3, CA-37, CA-38, CA-39 et la part classement intermédiaire de CA-70, réécrits ou précisés par la décision #278, sont livrés par `feat(pilot): show the intermediate ranking full screen like the mockup` : `Ranking` (`src/app/features/pilot/ranking.ts`) devient le plein écran de la maquette et reçoit de `Play` le nom et le total du quiz ; `GameStateService` garde `participant_order` de chaque ligne d'`intermediate_ranking` ; rendu vu dans Chromium 1440 × 900 seulement. CA-70 (couleurs des buzzers, décision #275) est livré par `feat(pilot): show the buzzer colors like the mockup` : la règle « buzzer N → couleur N » vit une fois dans `src/styles.scss` (`[data-buzzer='N']` pose `--player-color` et `--player-gradient`) ; les cartes du bandeau, les pastilles MCQ, les avatars « En attente », le spotlight, le fond ambiant de `Play` au buzz et le résumé du pied SPEED au buzz portent `data-buzzer` ; `GameStateService` garde `participant_order` du gagnant SPEED ; rendu vu dans Chromium 1440 × 900 seulement. Le 2026-12-17, `feat(games): resume an open game from the list and the dashboard`, décision #307 : part « partie reprise » de CA-45 (mention « Partie reprise à la question N » si k > 0), prouvée en jsdom et contre le hub réel, vue dans Chrome 1440 × 900. Le 2026-12-17, `feat(pilot): show the question band at the top of the piloting screen`, décision #309 : CA-71 (part « bande question pleine largeur en haut » seulement ; table, classement et colonne de droite à venir), CA-72 à CA-76 livrés : `PilotHeader` est la carte de tête de la bande, `Chrono` y est projeté ; `QuestionLine` porte le titre et le bandeau (seuil du titre long : 120 caractères, choix de l'agent) ; `McqChoice` est la carte compacte ; `SpeedControl` porte la carte « Réponse attendue » et les grands boutons ; `McqPlayerPill`, `McqCorrectionStats`, `McqNonVoters`, `SpeedSpotlight` et `SpeedAnswerPanel` sont retirés (CA-57, CA-59, CA-60, CA-66 à CA-68 remplacés, retirés du code) ; l'image de la ligne de question est écartée (dette médias, CA-72 contredit le périmètre) ; rendu vu dans Chromium 1440 × 900 seulement, textes au maximum du hub compris. Restent de #308 : CA-77 à CA-85 et la part du pied de CA-61 et CA-69. Le 2026-12-18, `feat(pilot): show the top-down table and its tiles`, décision #310 : CA-77 (sans le bouton « Déplacer », CA-81), CA-78, CA-79, CA-80 (part tuile ; la part « ligne du classement » attend CA-83), CA-71 (part « table à gauche, colonne de droite de 340 px » : le panneau des sons seul, le classement viendra au-dessus) et CA-82 (part disposition par défaut : ovale dans l'ordre des participants, la première en haut, positions en proportion du plan) livrés : `PilotTable` et `TableSeat` (`src/app/features/pilot/`), `seatsOf` et `tableMetaOf` ; `PlayerList` retiré (CA-63 à CA-65 retirés du code) ; CA-77 et CA-79 précisés (choix d'Olivier), puis CA-77 (singulier du compteur) et CA-80 (liste des buzzers inconnue) en revue ; prouvé en jsdom et contre le hub réel (`e2e/pilot-table.spec.ts`), vu dans Chrome 1440 × 900 (captures de la PR). Restent de #308 : CA-81, le reste de CA-82, CA-83 à CA-85, la part classement de CA-71 et CA-80, et la part du pied de CA-61 et CA-69. Le 2026-12-18, `feat(pilot): drag the buzzers on the table and keep their layout`, décision #311 : CA-81 et le reste de CA-82 livrés : bouton « Déplacer » / « Terminer », bandeau, poignées, glisser aux événements pointeur (souris et tactile) aimanté sur 10 px et gardé dans le plan, dans `PilotTable` ; positions et ovale par défaut dans `seat-layout.ts` ; disposition gardée par `KeptLayout` dans `localStorage` (`LOCAL_STORAGE`, `src/app/core/storage/`) ; CA-82 précisé (valeur illisible ou mal formée ignorée, constat reporté d'office) ; prouvé en jsdom et contre le hub réel (`e2e/pilot-table-layout.spec.ts`), vu dans Chrome 1440 × 900 (captures de la PR). Restent de #308 : CA-83 à CA-85, la part classement de CA-71 et CA-80, et la part du pied de CA-61 et CA-69. Le 2026-12-18, `feat(pilot): keep the ranking visible beside the table`, décision #312 : CA-83, CA-84, CA-85 (précisés : choix d'Olivier A à D, lectures annoncées), la part classement de CA-71 et CA-80 et la part du pied de CA-61 et CA-69 (« Classement aux buzzers ») livrés : `RankingPanel` et `ranking-rows.ts` (`src/app/features/pilot/`), `standing`, `move` et `rankingBroadcasts` de `GameStateService` ; `Ranking` (plein écran) et `dismissRanking()` retirés (CA-3, CA-37 à CA-39 retirés du code) ; prouvé en jsdom et contre le hub réel (`e2e/pilot-ranking.spec.ts`, reprise dans `e2e/resume-game.spec.ts`), vu dans Chrome 1440 × 900 (captures de la PR). Aucun CA de #308 ne reste à livrer ; le rang avant la première correction reste à trancher (lecture provisoire « — »).
**Sprint** : 6 (MCQ + classement + résultats), 7 (SPEED)
