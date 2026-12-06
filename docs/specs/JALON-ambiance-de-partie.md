# Jalon : ambiance de partie, côté Angular

> **Datation** : relevé d'Angular au HEAD `ac4c02c` (main) et du hub au HEAD de `main` le 2026-12-06 (lecture seule : US-010, US-014, `src/`). Le réel fait foi : re-confronter le code avant chaque tranche.
> **Source** : cadrage du 2026-12-06 (`grill-cadrage` avec Olivier, décisions Q1 à Q7, hub + Angular + firmware), puis réponses d'Olivier aux trois questions de cette session (#217 à #219).
> Document de cadrage, pas une US : il ne crée ni ne renumérote aucun CA. Les réécritures sont écrites dans [`US-ANG-008-pilotage.md`](US-ANG-008-pilotage.md) (CA-5, CA-35, CA-36, CA-40), marquées « 2026-12-06 ».

## Objectif

Une vraie soirée avec un seul buzzer. Le hub émettra deux messages aux buzzers (`game_started`, `intermediate_ranking`) ; côté Angular, le maître en tient le rythme avec deux boutons : « Lancer la première question » (l'écran de départ des buzzers, `start-05`, reste affiché jusqu'à ce clic) et « Afficher le classement » (entre deux questions, `rank-01`). Aucun minuteur : le maître décide.

**Hors jalon** (`DEBTS.md`) : `game_end` et `rank-03` (lot B), médias (après les CrowPanel Advanced), plusieurs vrais buzzers, classement intermédiaire automatique, `SoundPanel`.

## 1. État de départ (relevé)

- Le bouton « Déclencher la question » existe (`play.html`, statut `OPEN`, `trigger_title`). Après la réponse de `POST /start`, Angular pose `OPEN` localement (#130) : il n'attend et ne traite aucun message de démarrage.
- `GameStateService.dispatch()` n'a aucun cas `intermediate_ranking` : le signal `ranking` n'existe pas, seul `finalRanking` (fin de partie) existe. `RankingComponent` et `dismissRanking()` ne sont pas écrits. `RankingEntry` n'a pas `participant_order` (le hub ne l'envoie pas).
- Hub `main` : ni `game_started` ni émission de `intermediate_ranking` ; `trigger_intermediate_ranking` est accepté dans tous les états actifs (US-014 CA-1, CA-2, CA-5).
- `Play` charge déjà le quiz (`QuizService.getById`) : nom et nombre de questions sont disponibles sans appel de plus (le nom est à lire dans la même réponse).

## 2. Tranches Angular (une PR chacune, après les tranches 4 et 5 du hub)

| # | Titre du commit | CA visés | Smoke |
|---|---|---|---|
| 1 | `docs(specs): frame the game ambiance milestone on the Angular side` (cette session) | — | non |
| 2 | `feat(pilot): launch the first question` | US-ANG-008 CA-5 (réécrit) | oui |
| 3 | `feat(pilot): show the intermediate ranking` | US-ANG-008 CA-3, CA-35 à CA-40 (réécrits) | oui |

## 3. Réécritures

| CA | Ce que le jalon applique |
|---|---|
| 008 CA-5 (#217) | Tant que `questionIndex === null`, le bouton `OPEN` est « Lancer la première question », au-dessus du nom du quiz et de « N questions ». Il envoie `trigger_title` : le hub n'a pas de nouveau message, `game_started` n'enchaîne pas seul. Ensuite le libellé reste « Déclencher la question ». |
| 008 CA-35 (#218) | Le bouton « Afficher le classement » est dans `Play` (le `SoundPanel` n'existe pas, YAGNI), en `QUESTION_CLOSED` et en `OPEN` après au moins une question jouée. Absent avant la première question (aucun score) et pendant une question (les buzzers ne doivent pas quitter leur écran de jeu). |
| 008 CA-36 (#218) | Clic = `trigger_intermediate_ranking`, bouton jamais désactivé. |
| 008 CA-37 à 39 (#219) | Inchangés : `intermediate_ranking` pose `ranking`, `RankingComponent` s'affiche en overlay fermable qui ne bloque pas le pilotage ; `dismissRanking()` le retire. |
| 008 CA-40 | Inchangé : `INVALID_STATE` → toast « Classement indisponible dans cet état ». |

## 4. Constats reportés d'office (hors partie jouée ou sans choix d'Olivier)

| Sujet | Comportement écrit |
|---|---|
| `participant_order` absent du `ranking` | Non lu ; les lignes se rapprochent par `participant_name` (comme `withScoresOf`). |
| `game_started` reçu par Angular | À ignorer (message inconnu de `dispatch()`). À confirmer côté hub : s'il est envoyé aux admins, un test le fixe. |
| Overlay et nouvelle question | Un overlay ouvert reste ouvert si le maître avance : il le ferme lui-même. Si la partie se termine, la navigation vers `/pilot/results` le démonte. |

## 5. Points à challenger

- Le bouton de classement absent pendant une question va plus loin que le hub (US-014 CA-2) : le maître ne peut pas montrer le classement en pleine question. Réouverture : un maître qui le demande.
- Hub : le contenu `intermediate_ranking` est décidé dans la session de cadrage du hub ; si elle ajoute ou retire un champ, CA-38 se réaligne.
