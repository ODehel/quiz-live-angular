# US-ANG-003 — Gestion des questions

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** lister, filtrer, créer, modifier et supprimer les questions de la banque, et leur associer des fichiers image ou audio,

> **Jalon « Préparer ses quiz depuis Angular »** (2026-12-05, [JALON-preparer-quiz.md](JALON-preparer-quiz.md), décisions #202 à #207) : sont dans le jalon la pagination (CA-8, CA-9), les actions de ligne (CA-10 à CA-12) et le formulaire (CA-13 à CA-32) ; les filtres (CA-4 à CA-7) et les médias (CA-33 à CA-39) sont **hors jalon** (Q2). Les CA réécrits portent la mention « Réécrit le 2026-12-05 » ; l'ancienne règle est résumée à côté.
> **afin de** constituer et maintenir le contenu de mes quiz.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `QuestionService` ≥ 80 %. Couverture `QuestionListComponent` et `QuestionFormComponent` ≥ 70 %.

---

### Liste et filtrage des questions — `QuestionListComponent`

#### Chargement initial

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | Au chargement, `GET /api/v1/questions?page=1&limit=20` et `GET /api/v1/themes` sont appelés en parallèle via `forkJoin` | La liste des questions et la liste des thèmes (pour le filtre) sont disponibles simultanément. **Implémenté le 2026-11-26** (`feat(questions): list the questions with their total`, décisions #120 et #121) : `QuestionList` (`features/questions/question-list.ts`) s'abonne à un `forkJoin` de `QuestionService.list()` (`GET /api/v1/questions?page=1&limit=20`) et de `ThemeService.list()` (`GET /api/v1/themes?page=1&limit=100`, la méthode de la page des thèmes) ; rien n'est affiché tant que les deux réponses ne sont pas arrivées ; ni état de chargement ni message d'erreur (une panne laisse le titre seul, `DEBTS.md`). Les thèmes ne servent encore qu'à nommer la pastille de chaque carte (le filtre, CA-4, n'existe pas) ; non vu dans un navigateur |
| CA-2 | La liste affiche pour chaque question : titre tronqué, thème, badge de type (MCQ / SPEED), indicateur de niveau (5 points), durée, points, icônes médias | Les icônes image et audio indiquent visuellement la présence d'un fichier (`image_path` ou `audio_path` non null). **Implémenté le 2026-11-26** (décision #121, forme de la maquette `quiz-buzzer-questions-list.html`) : par carte, dans l'ordre du hub, le badge `MCQ` (icône `list`) ou `SPEED` (icône `zap`), le nom du thème, `+points`, le titre en entier (deux lignes au plus par le style), cinq points dont `level` sont pleins avec « Niveau N », la durée « 30s » avec l'icône `clock`, et l'icône `image` et/ou `music` seulement si le chemin n'est pas `null`. **Précisions décidées le 2026-11-26 (décision #121, à valider) :** un thème absent de la liste n'a pas de pastille (jamais l'identifiant brut) ; ni invitation ni message pour une liste vide. Les actions de carte (crayon, corbeille, CA-10 à CA-12) ne sont pas affichées. Non vu dans un navigateur : troncature à deux lignes, grille et couleurs non regardées |
| CA-3 | Le total de résultats retourné par le serveur (`total`) est affiché à côté des filtres | Mis à jour à chaque requête. **Implémenté le 2026-11-26** (décision #121, sans les filtres, CA-4) : « N au total » dans l'en-tête, à côté du titre (la maquette), le `total` du hub et non le nombre de cartes ; absent avant la réponse ; « 0 au total » quand le hub n'a aucune question. La requête suit la page demandée (CA-8 et CA-9, 2026-12-05) |

#### Filtrage

| # | Critère | Résultat attendu |
|---|---|---|
| CA-4 | Chaque changement de filtre (thème, type, niveau min/max, points min/max) déclenche un nouvel appel `GET /api/v1/questions` avec les paramètres mis à jour | Filtrage 100 % côté serveur — aucun filtre local. **Implémenté le 2026-12-22** (`feat(questions): filter the questions by theme, type and level`) pour le thème, le type et le niveau min/max : liste déroulante des thèmes, bascule Tous/MCQ/SPEED, deux listes de niveau 1 à 5 ; un changement relance `GET /api/v1/questions` (`theme_id`, `type`, `level_min`, `level_max`) à partir de la page 1 ; la pagination garde les filtres. **Complété le 2026-12-23** (`feat(questions): filter the questions by duration and points`, décision #324) : le niveau passe dans le popover « Filtres avancés », avec la durée (5 à 60 s, `time_limit_min`/`time_limit_max`) et les points (1 à 50, `points_min`/`points_max`), appliqués à chaque saisie, sans bouton « Appliquer ». La recherche par titre n'existe pas |
| CA-5 | Les filtres de plage (niveau min/max, points min/max) sont validés avant l'envoi : min ≤ max | Si min > max, le filtre invalide est marqué en rouge et la requête n'est pas émise. **Implémenté le 2026-12-22 pour le niveau, le 2026-12-23 pour la durée et les points** : les deux bornes passent en `aria-invalid` et la requête n'est pas émise ; une valeur hors du domaine du hub ou non entière est marquée de même ; la pagination garde les derniers filtres valides ; une plage jamais envoyée est oubliée à la fermeture du popover, et ne bloque ni le thème ni le type |
| CA-6 | `level` exact et `level_min`/`level_max` sont mutuellement exclusifs — le composant n'expose qu'un filtre de plage | Conforme à la règle d'exclusivité de l'US-006 serveur — Angular n'envoie jamais `level` et `level_min` simultanément. **Implémenté le 2026-12-22** : `QuestionFilters` n'a que `levelMin` et `levelMax` |
| CA-7 | Le bouton "Réinitialiser" remet tous les filtres à leur valeur par défaut et relance `GET /api/v1/questions` sans paramètres de filtre | Appel sans query params de filtrage. **Implémenté le 2026-12-22** : le bouton « Réinitialiser » remet les contrôles à « Tous » et rappelle la page 1 sans filtre ; celui du popover ne vide que les trois plages |

#### Pagination

| # | Critère | Résultat attendu |
|---|---|---|
| CA-8 | `PaginatorComponent` affiche la page courante, le total de pages et les boutons de navigation | Conforme à `{ page, total_pages }` de la réponse serveur. **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), #206 point 5) : c'est le `Paginator` existant (`shared/ui/paginator` : « Précédent », « Page N sur M », « Suivant », désactivés aux bornes), rendu seulement si `total_pages > 1`, comme la liste des parties (`game-list.html:41`, #193). Tranche 1. **Implémenté le 2026-12-05** (`feat(questions): page through the questions`, décision #208) : `Paginator` branché sur `QuestionList` ; la page est un état du composant (ni URL, ni conservée), l'ancienne page reste affichée pendant le chargement. Non vu dans un navigateur |
| CA-9 | Un clic sur « Précédent » ou « Suivant » appelle `GET /api/v1/questions?page=N&limit=20` | **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), Q8, #206 point 5 ; ancienne règle : numéros de page et filtres actifs conservés, sans objet sans filtres) : aucun paramètre de filtre. Après une suppression (CA-12) qui vide la page courante (`data: []` avec `total` > 0), la dernière page est chargée (motif `isPastTheEnd` de `game-list.ts:23-25` et `63`). Tranche 1. **Implémenté le 2026-12-05** (décision #208) : `QuestionService.list(page = 1)` ; un clic appelle `GET /api/v1/questions?page=N&limit=20`, sans filtre ; les thèmes ne sont lus qu'une fois. **Le repli sur la dernière page après suppression est livré le 2026-12-05 avec la suppression** (#211, tranche 4) ; un échec de page n'est pas traité (`DEBTS.md`) |

#### Actions sur une ligne

| # | Critère | Résultat attendu |
|---|---|---|
| CA-10 | Le bouton d'édition (crayon) navigue vers `/content/questions/:id` | Le formulaire se charge en mode édition avec les données de la question. Livré par la tranche 3 (édition), pas la 4 (#206 point 4) **Implémenté le 2026-12-05** (`feat(questions): edit a question`, décision #210) : un bouton crayon (`aria-label` « Modifier la question », icône `pencil`) dans le pied de chaque carte navigue vers `/content/questions/:id` ; la carte entière n'est pas cliquable. Non vu dans un navigateur |
| CA-11 | Le bouton de suppression (corbeille) ouvre `ConfirmDialogComponent` avec le titre de la question | La confirmation est requise avant tout appel réseau. **Implémenté le 2026-12-05** (décision #211, tranche 4) : corbeille `question-delete` (`aria-label` « Supprimer la question », icône `trash-2`) à droite du crayon dans le pied de carte ; un clic ouvre `ConfirmationService` (variante `destructive`, titre « Supprimer la question ? », message « La question « titre » sera supprimée. », boutons « Supprimer » et « Annuler », **textes inventés, à challenger**) ; annuler ne fait rien. Rendu et dialogue non vus dans un navigateur |
| CA-12 | Après confirmation, `DELETE /api/v1/questions/:id` est appelé | **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), #206 point 9, #207 ; ancienne règle : `204` rechargé, `409 QUESTION_IN_QUIZ` en message explicite) : `204` : la page courante est rechargée (la dernière page si elle est vide, CA-9) ; `409 QUESTION_IN_QUIZ` : toast d'erreur « Cette question appartient à un ou plusieurs quiz », sans rechargement ; `409 QUESTION_IN_GAME` : toast d'erreur « Cette question a été jouée dans une partie », sans rechargement (**choix de l'orchestrateur, à challenger** ; à revérifier à la tranche 4 contre ce que la tranche hub 1 aura réellement livré) ; toute autre erreur (`404` compris) : toast d'erreur « La question n'a pas pu être supprimée ». Le code est lu dans `error` du corps. Tranche 4, après la tranche hub 1 (aujourd'hui `500`). **Implémenté le 2026-12-05** (décision #211) : `QuestionService.delete(id)` (`Promise<void>`, `204` non lu) ; le code d'erreur est lu avec `hubCodeOf` ; toasts d'erreur de 4 s ; **aucun toast de succès** (le CDC n'en prévoit pas, choix de l'agent, à challenger) ; `204` : la page affichée est relue, la dernière page s'il n'en reste aucune (CA-9) |

---

### Formulaire de création / édition — `QuestionFormComponent`

#### Initialisation du formulaire

| # | Critère | Résultat attendu |
|---|---|---|
| CA-13 | En mode création (`/content/questions/new`), `GET /api/v1/themes` est appelé pour peupler le select de thème | Le formulaire est vide avec les valeurs par défaut : type MCQ, niveau 3, durée 30 s, points 10. **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), Q4, #206 points 1 et 10 ; ancienne règle : points 200, hors des bornes du hub) : les thèmes viennent de `ThemeService.list()` (100 au plus). Sans aucun thème : sélecteur vide, formulaire invalide, sans message dédié (dette). Le bouton « Nouvelle question » de la liste arrive avec cette tranche (tranche 2) **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : `QuestionForm` sur `/content/questions/new` (groupe `content`, sous `noActiveGameGuard`) : `ThemeService.list()` (100 au plus) peuple le sélecteur ; défauts MCQ, niveau 3, 30 s, 10 points ; aucun thème : sélecteur réduit à son invite, formulaire invalide, champ thème en erreur comme tout champ obligatoire, sans message propre. « Nouvelle question » dans l'en-tête de `QuestionList`. Non vu dans un navigateur **Complété le 2026-12-29** (décision #340) : « sans aucun thème … sans message dédié » ne vaut plus, voir CA-58 à CA-60 |
| CA-14 | En mode édition (`/content/questions/:id`), `GET /api/v1/questions/:id` et `GET /api/v1/themes` sont appelés en parallèle | Le formulaire est prérempli avec toutes les valeurs de la question existante. Précision du jalon : la lecture complète est distincte de `QuestionService.getById` de `Play`, qui ne rend que `correct_answer` (#138) **Implémenté le 2026-12-05** (`feat(questions): edit a question`, décision #210) : `QuestionForm` sur `/content/questions/:id` (groupe `content`, après `questions/new`) lit `QuestionService.read(id)` (`GET /api/v1/questions/:id`, lecture complète, `getById` de `Play` intact) et `ThemeService.list()` dans un `forkJoin` ; aucun formulaire n'est affiché avant la lecture ; type, thème, titre, choix et case cochée (ou réponse SPEED), niveau, durée et points sont préremplis. Durée hors pas (ex. 7 s) : la valeur lue est affichée et renvoyée tant que le curseur n'est pas touché (dette). Non vu dans un navigateur |
| CA-15 | En mode édition, si l'ID dans l'URL est inexistant (`404`), le composant navigue vers `/content/questions` avec un toast d'erreur | Pas d'affichage d'un formulaire vide trompeur. Précision du jalon (#206 point 8) : `400 INVALID_UUID` à la lecture est traité comme `404` ; un `404` au `PUT` (question supprimée entre-temps) : toast générique de CA-29, sans navigation **Implémenté le 2026-12-05** (`feat(questions): edit a question`, décision #210) : `404` et `400 INVALID_UUID` à la lecture, mais aussi toute autre erreur de lecture (`500`, réseau, thèmes) : toast « La question n'a pas pu être ouverte » (texte inventé) puis `/content/questions` ; `404` au `PUT` : toast « Erreur serveur, réessayez », sans navigation |
| CA-58 | En création, tant que la liste des thèmes n'est pas arrivée, le sélecteur de thème est désactivé et affiche « Chargement des thèmes… » ; le reste du formulaire reste utilisable | **Ajouté le 2026-12-29** (`fix(questions): show a message when themes fail to load`, décision #340). En édition, aucun état nouveau : le formulaire n'est affiché qu'une fois la question et les thèmes lus (CA-14) |
| CA-59 | En création, si la liste des thèmes ne peut pas être chargée, « Impossible de charger les thèmes. Rechargez la page pour réessayer. » s'affiche sous le champ Thème (`role="alert"`, lié au sélecteur) ; le reste du formulaire reste affiché | **Ajouté le 2026-12-29** (`fix(questions): show a message when themes fail to load`, décision #340). L'erreur n'atteint plus le gestionnaire global. Au clic sur « Créer la question », « Le thème est obligatoire » s'ajoute sous ce message. En édition, CA-15 inchangé |
| CA-60 | En création, si le hub n'a aucun thème, « Aucun thème pour le moment. Créez un thème » s'affiche sous le champ Thème ; « Créez un thème » est un lien vers `/content/themes` | **Ajouté le 2026-12-29** (`fix(questions): show a message when themes fail to load`, décision #340). Suivre le lien avec une saisie en cours demande confirmation (CA-61) |

#### Toggle MCQ / SPEED

| # | Critère | Résultat attendu |
|---|---|---|
| CA-16 | En mode création, le toggle MCQ / SPEED est actif et bascule l'affichage de la section "Propositions" | **Réécrit le 2026-12-24** (CA-47, décision #331) : le toggle est devenu deux cartes `MCQ` / `SPEED` (mêmes `aria-pressed`) ; ce qui suit date du 2026-12-05. MCQ : 4 champs de choix + sélecteur de bonne réponse — SPEED : 1 champ "Réponse attendue" **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : deux boutons `MCQ` / `SPEED` (`aria-pressed`) ; les saisies des deux types sont gardées. Non vu dans un navigateur |
| CA-17 | En mode édition, le toggle est **désactivé** (type immuable côté serveur) | L'indicateur de type est affiché en lecture seule — aucune interaction possible **Implémenté le 2026-12-05** (`feat(questions): edit a question`, décision #210) : en édition le type est une étiquette `MCQ` / `SPEED` en lecture seule, sans bouton |

#### Validation MCQ

| # | Critère | Résultat attendu |
|---|---|---|
| CA-18 | Les 4 champs de choix sont obligatoires, non vides, maximum 40 caractères chacun | Message d'erreur inline sous le champ en erreur **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : choix rognés ; message sous chaque champ en erreur une fois touché, tous après le clic sur « Créer la question » (textes inventés : « Ce champ est obligatoire », « 40 caractères maximum », `DEBTS.md`) |
| CA-19 | Les 4 choix doivent être distincts (comparaison insensible à la casse) | Message d'erreur inline "Les choix doivent être uniques" dès la saisie **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : tous les exemplaires d'un doublon portent « Les choix doivent être uniques » dès la saisie (`question-fields.ts`) |
| CA-20 | La bonne réponse est désignée via une case radio sur la ligne du choix correspondant | Aucune case cochée au départ d'une création, exactement une à l'envoi — le choix coché doit correspondre à l'un des 4 choix saisis. **Réécrit le 2026-12-22** (`fix(questions): stop checking an answer by default`, décision #321 ; ancienne règle : exactement une case cochée, la première au départ) : sans case cochée, la question n'est pas envoyée (CA-26) et « Choisissez la bonne réponse » s'affiche sous les propositions au clic sur « Créer la question », pas avant ; le message disparaît dès qu'une case est cochée. En édition, la réponse enregistrée est cochée. **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : une case radio par ligne ; envoyée : `choices[index]` |
| CA-21 | La case radio se déplace automatiquement si la valeur du choix sélectionné est modifiée | La correspondance `correct_answer === choices[i]` est réévaluée à chaque frappe **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : le formulaire retient l'index de la ligne cochée : la case reste sur sa ligne quand le texte change, `correct_answer` est le texte courant |

#### Validation SPEED

| # | Critère | Résultat attendu |
|---|---|---|
| CA-22 | Le champ "Réponse attendue" est obligatoire, 1–40 caractères | Message d'erreur inline sous le champ **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : réponse rognée, 1 à 40 caractères ; la réponse et les choix ne sont validés que pour leur type |

#### Paramètres (sliders)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-23 | Le slider Niveau couvre 1 à 5, avec affichage temps réel de la valeur et de la représentation visuelle (points colorés) | Valeur par défaut : 3 **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : curseur natif 1 à 5, « Niveau N » et cinq points colorés en temps réel |
| CA-24 | Le slider Durée couvre 5 à 60 secondes (pas de 5), avec affichage temps réel | Valeur par défaut : 30 s. **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), Q4 ; ancienne règle : 5 à 120 s) : bornes du hub ; la maquette (5 à 120) n'est pas suivie. Une question existante hors pas (ex. 7 s, créée par l'API) n'est pas traitée (dette) **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : curseur natif 5 à 60 pas 5, « N s » en temps réel ; durée hors pas : valeur lue gardée en édition (CA-14, #210), reste une dette |
| CA-25 | Le slider Points couvre 1 à 50 (pas de 1), avec affichage temps réel | Valeur par défaut : 10 pts. **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), Q4 ; ancienne règle : 50 à 500 par 50, défaut 200) : bornes du hub, le firmware affiche « +N pts » de 1 à 50 **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : curseur natif 1 à 50, « N pts » en temps réel |

#### Soumission — création

| # | Critère | Résultat attendu |
|---|---|---|
| CA-26 | Un clic sur "Créer la question" déclenche la validation complète du formulaire avant tout appel réseau | Si invalide : tous les champs en erreur sont mis en évidence — aucun appel HTTP. **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), #206 point 2) : la validation couvre le titre, de 10 à 250 caractères après `trim` et réduction des espaces, commençant par une majuscule, avec un message en ligne ; tout autre `400` du hub (`VALIDATION_ERROR`, `INVALID_THEME`…) : toast générique de CA-29 **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : tout est validé avant l'appel, tous les champs en erreur sont marqués (`aria-invalid` et message) ; titre nettoyé (`trim`, blancs réduits), 10 à 250 caractères, majuscule initiale `/^\p{Lu}/u` (règle du hub non lue, dette) ; tout autre refus du hub : toast « Erreur serveur, réessayez ». **Complété le 2026-12-22** (décision #321) : pour une MCQ, la validation couvre aussi la bonne réponse (CA-20) : aucune case cochée → « Choisissez la bonne réponse » sous les propositions, aucun appel HTTP ; une SPEED n'est pas concernée |
| CA-27 | Si valide, `POST /api/v1/questions` est appelé avec le payload complet | En cas de `201` : navigation vers `/content/questions` avec toast "Question créée" **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : `QuestionService.create(dto)` (`Promise<void>`, la réponse n'est pas lue) ; `choices` seulement pour une MCQ ; `201` : toast « Question créée » (4 s) puis `/content/questions` |
| CA-28 | En cas de `409 QUESTION_ALREADY_EXISTS` : message d'erreur inline sous le champ titre "Ce titre existe déjà" | Pas de navigation — le formulaire reste ouvert **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : le code est lu dans `error` (`hubCodeOf`, extrait en `core/hub/hub-code.ts`) ; « Ce titre existe déjà » sous le titre jusqu'à la frappe suivante dans le titre |
| CA-29 | En cas d'erreur réseau ou `5xx` : toast d'erreur générique "Erreur serveur, réessayez" | Pas de navigation **Implémenté le 2026-12-05** (`feat(questions): create a question`, décision #209) : toast « Erreur serveur, réessayez » (4 s) pour tout autre échec, `400` du hub compris ; le formulaire reste ouvert |

#### Soumission — édition

| # | Critère | Résultat attendu |
|---|---|---|
| CA-30 | Un clic sur "Enregistrer les modifications" appelle `PUT /api/v1/questions/:id` avec la question entière | **Titre réécrit le 2026-12-24** (CA-45, décision #331) : la page est titrée par l'énoncé de la question, plus par « Modifier la question » (gardé tant qu'elle n'est pas lue) ; le reste est inchangé. **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), Q3, #206 point 3 ; ancienne règle : `PATCH` des seuls champs modifiés, US-007 repoussée) : voir « Payload du PUT » ; l'appel est toujours émis, même sans modification **Implémenté le 2026-12-05** (`feat(questions): edit a question`, décision #210) : titre « Modifier la question », bouton « Enregistrer les modifications » ; `QuestionService.update(id, dto)` (`Promise<void>`) envoie `PUT /api/v1/questions/:id` avec la question entière (`type`, `theme_id`, `title` nettoyé, `correct_answer`, `level`, `time_limit`, `points`, `choices` pour une MCQ seulement, jamais `id`), même sans modification ; les validations de la création s'appliquent avant l'appel |
| CA-31 | En cas de `200` : navigation vers `/content/questions` avec toast "Question mise à jour" | Si `last_updated_at` inchangé (données identiques), le toast est quand même affiché. Le toast « Aucune modification détectée » est supprimé (#206 point 3) **Implémenté le 2026-12-05** (`feat(questions): edit a question`, décision #210) : `200` : toast « Question mise à jour » (4 s) puis `/content/questions` ; aucun toast « Aucune modification détectée » |
| CA-32 | En cas de `409 QUESTION_ALREADY_EXISTS` : message d'erreur inline sous le champ titre | Même comportement qu'en création **Implémenté le 2026-12-05** (`feat(questions): edit a question`, décision #210) : `409 QUESTION_ALREADY_EXISTS` : « Ce titre existe déjà » sous le titre jusqu'à la frappe suivante, ni toast ni navigation, comme en création |

---

### Upload de médias — intégré dans `QuestionFormComponent`

> **Livré le 2026-12-22** (`feat(questions): add an image or a sound to a question`, choix d'Olivier aux cartes de la porte 1) : CA-33 à CA-39, par `QuestionMedia` (`features/questions/question-media.ts`, une zone par type, montée deux fois par `QuestionForm`), `QuestionService.uploadMedia`, `deleteMedia` et `readMedia`, et `shared/domain/media-file`. Précisions de la session ci-dessous ; l'aperçu du son et l'envoi enchaîné à la création restent hors périmètre (`DEBTS.md`).

| # | Critère | Résultat attendu |
|---|---|---|
| CA-33 | En mode **création**, les zones de dépôt image et audio sont affichées mais désactivées | Une infobulle indique "Sauvegardez d'abord la question pour ajouter des médias" — aucun appel réseau possible. **Précisé le 2026-12-22** (choix d'Olivier) : la création ne chaîne pas d'envoi ; la zone est un bouton désactivé portant l'infobulle (`title`), le sélecteur de fichier aussi |
| CA-34 | En mode **édition**, les zones de dépôt sont actives et acceptent des fichiers par glisser-déposer ou par clic | Ouverture du sélecteur de fichiers natif au clic. **Précisé le 2026-12-22** : les zones sont jointes aux données de la question lue, une par type, sous les curseurs ; le fichier déposé sur la zone part comme un fichier choisi |
| CA-35 | Avant d'envoyer le fichier, une validation locale vérifie la taille (≤ 10 Mo) et le type MIME attendu | Si invalide : message d'erreur inline "Fichier trop volumineux (max 10 Mo)" ou "Type non accepté" — aucun appel réseau. **Précisé le 2026-12-22** (choix d'Olivier : le hub gagne sur la maquette, qui disait « MP3, WAV · Max 5 Mo ») : une image est un JPEG (`image/jpeg`, `.jpg`, `.jpeg`) ; **depuis le 2026-12-24 (CA-51)** aussi un PNG ou un WebP, réduits en JPEG avant l'envoi, et le message devient « Seuls les fichiers JPEG, PNG ou WebP sont acceptés » ; un son un WAV (`audio/wav`, `audio/x-wav`, `audio/wave`, `.wav`), 10 Mo au plus, cette taille comprise ; le type est jugé avant la taille ; messages « Seuls les fichiers JPEG sont acceptés », « Seuls les fichiers WAV sont acceptés » et « Fichier trop volumineux (max 10 Mo) », les mêmes pour un refus du hub (`INVALID_MEDIA_TYPE`, `FILE_TOO_LARGE`) ; tout autre refus : « Erreur serveur, réessayez » |
| CA-36 | Si les validations locales passent, `POST /api/v1/questions/:id/media` est appelé avec `multipart/form-data` contenant `type` et `file` | En cas de `200` : les champs `image_path` / `audio_path` du signal local sont mis à jour — aperçu affiché. **Précisé le 2026-12-22** (choix d'Olivier) : l'aperçu d'une image est sa miniature, lue avec le jeton (CA-39) ; celui d'un son est son nom, sans écoute ; le fichier part typé `image/jpeg` ou `audio/wav` quel que soit le type du navigateur (hub US-016 CA-9) ; un fichier qui en remplace un autre garde le même chemin, la miniature est relue ; pendant l'envoi, la zone et les boutons sont désactivés ; un refus laisse la zone d'avant (dépôt ou ancien aperçu) et dit pourquoi |
| CA-37 | Si une image ou un audio est déjà présent, un bouton de suppression est disponible sur l'aperçu | Un clic ouvre `ConfirmDialogComponent` |
| CA-38 | Après confirmation, `DELETE /api/v1/questions/:id/media/image` ou `DELETE /api/v1/questions/:id/media/audio` est appelé | En cas de `204` : l'aperçu disparaît, la zone de dépôt réapparaît |
| CA-39 | Le chemin retourné par le serveur (`image_path` / `audio_path`) est préfixé par `environment.serverUrl` pour construire l'URL absolue de prévisualisation | `http://192.168.1.10:3000/uploads/questions/<uuid>-image.jpg`. **Réécrit le 2026-12-22** (choix d'Olivier) : le hub ne sert `/uploads` qu'avec un jeton (hub US-016 CA-31 à CA-34) et une balise `img` n'en envoie pas ; l'application lit donc le fichier par `HttpClient` à son chemin relatif (l'intercepteur pose le jeton, `proxy.conf.json` relaie `/uploads`), en fait un `Blob` affiché par une URL d'objet, libérée au remplacement, au retrait et à la sortie. `environment.serverUrl` n'existe pas dans ce dépôt. Si la lecture échoue, le nom reste, sans message |
| CA-40 | Un champ du formulaire de question en erreur (thème, titre, chaque choix, réponse attendue) est relié à son message d'erreur inline | Le champ porte `aria-describedby`, dont la valeur est l'identifiant du message affiché sous lui ; l'attribut est posé exactement quand le message s'affiche (même condition que `aria-invalid`) et absent sinon ; chaque message a un identifiant distinct. **Ajouté le 2026-12-12**. **Complété le 2026-12-22** (décision #321) : quand « Choisissez la bonne réponse » s'affiche (CA-20), les quatre cases « Bonne réponse » portent `aria-invalid` et `aria-describedby` vers ce message ; ni l'un ni l'autre sinon |
| CA-41 | Les listes et zones de saisie du formulaire de question reprennent l'habillage de la maquette : la liste « Thème » a le chevron de `.field-select`, la zone « Titre » la hauteur et l'interligne de `.field-textarea` | **Ajouté le 2026-12-13** (visuel inerte repris d'office à la porte 1 de `feat(ui): align the form controls with the mockup`, décision #271) ; maquette `quiz-buzzer-question-form.html`. Liste : `appearance: none`, chevron SVG de la maquette (14 px, à 12 px du bord droit), `padding-right` 36 px, curseur main ; une seule définition globale (`select.field-input`, `styles.scss`). Zone de texte : hauteur minimale 80 px, interligne 1.5. Texte d'exemple (placeholder) des champs en `--text-muted`. Comportement inchangé (CA-18, CA-19, CA-26). **Implémenté le 2026-12-13** (`feat(ui): align the form controls with the mockup`, décision #271) : `styles.spec.ts` (règles écrites) et `question-form.spec.ts`, bloc `the look of the mockup` ; vu dans un navigateur (capture de la PR) |
| CA-42 | Les curseurs Niveau, Durée et Points (CA-23 à CA-25) reprennent les « Range sliders » du design system § 9, avec un seul thumb | **Ajouté le 2026-12-13** (choix d'Olivier aux cartes de la porte 1 de `feat(ui): align the form controls with the mockup`, décision #271). Par curseur : libellé à gauche et valeur courante à droite, en violet (`--accent-primary`, mono 11 px, graisse 600 ; « Niveau N » précédé des cinq points du CA-23, « N s », « N pts ») ; piste de 6 px (`--bg-base`, rayon 3 px) remplie d'un dégradé `--accent-primary` → `--accent-vivid` jusqu'au centre de la poignée ; poignée blanche de 14 px avec halo violet ; sous la piste, les repères min et max en mono 10 px `--text-muted` : « 1 » et « 5 », « 5 s » et « 60 s », « 1 pts » et « 50 pts » (bornes du hub, mêmes unités que la valeur). Bornes, pas, valeurs par défaut, saisie au clavier et valeurs envoyées inchangés. Une durée hors pas (7 s, dette existante) remplit la piste selon la valeur lue. **Implémenté le 2026-12-13** (`feat(ui): align the form controls with the mockup`, décision #271) : `range-fill.spec.ts`, `styles.spec.ts`, `question-form.spec.ts` (bloc `sliders`) ; vu dans un navigateur (capture de la PR) |
| CA-43 | La case « Bonne réponse » de chaque choix MCQ (CA-20) a l'apparence de la case carrée `.choice-checkbox` de la maquette | **Ajouté le 2026-12-13** (choix d'Olivier aux cartes de la porte 1 de `feat(ui): align the form controls with the mockup`, décision #271). Le bouton radio natif est gardé (groupe `correct-choice`, flèches du clavier, nom accessible « Bonne réponse : choix N », anneau de focus du navigateur) ; seule son apparence change : carré de 22 px, bord 2 px `--border-default`, rayon 6 px, bord `--text-secondary` au survol ; coché : fond et bord `--semantic-success`, coche blanche de 12 px. Chaque choix est une ligne `.choice-item` : lettre A à D, case, saisie ; la ligne de la bonne réponse cochée est verte (`is-correct`, bord et fond `--semantic-success`, lettre verte), la ligne qui a le focus a l'anneau violet. Reprise le 2026-12-23 (choix d'Olivier, `fix(questions): align the choices with the mockup`) ; non reprise : la croix et « Ajouter une proposition » (le hub impose 4 propositions). **Implémenté le 2026-12-13** (`feat(ui): align the form controls with the mockup`, décision #271) : `styles.spec.ts`, `question-form.spec.ts` (bloc `the look of the mockup`)  ; rendu non vu dans un navigateur depuis #264 (dette) |
| CA-44 | Si l'un des deux appels de la liste échoue (`GET /api/v1/questions?page=N&limit=20` ou `GET /api/v1/themes`, hub éteint, `401`, `500`), « Impossible de charger les questions. » et un bouton « Réessayer » remplacent toute la liste (`role="alert"`, `data-testid="questions-error"`) : aucune carte, et ni « N au total » ni « 0 au total » | Vaut au chargement, à un changement de page (CA-9) et à la relecture après une suppression (CA-12). La liste est inconnue, pas vide. Le titre et « Nouvelle question » restent ; pas de toast. **Réécrit le 2027-01-02** (décision #359) : « Réessayer » redemande la même page avec les mêmes filtres, et les thèmes s'ils manquent, comme US-ANG-004 CA-19. Après un échec, la liste reste utilisable : le paginateur, s'il y avait plusieurs pages, reste affiché sur la dernière position lue, et la page demandée ensuite se charge ; un chargement réussi efface le message. Constat reporté d'office : le CDC est muet sur l'échec, hors partie jouée. **Ajouté le 2026-12-16** (choix d'Olivier). **Implémenté le 2026-12-16** (`fix(themes): show a message when the list cannot be loaded`, décision #302) : `question-list.spec.ts` |
| CA-45 | La page du formulaire s'ouvre sur un surtitre à icône (« Création d'une question » ou « Édition d'une question »), un titre et une phrase d'introduction : en création le titre est « Nouvelle question » et la phrase « Choisissez le type, écrivez l'énoncé et les réponses de la question. » ; en édition le titre est l'énoncé de la question tel que le hub le tient (il ne suit pas la frappe ; « Modifier la question » tant que la question n'est pas lue) et la phrase « Modifiez les informations de cette question. » | **Ajouté le 2026-12-24** (choix d'Olivier à la porte 1 de `feat(questions): align the question form with the mockup`, décision #331). Réécrit le titre « Modifier la question » de CA-30. Maquette : `.page-header-edit`. Écartés : l'indicateur « Enregistré il y a 2 min » (aucune donnée) et la mention de l'aperçu (hors périmètre) |
| CA-46 | Le formulaire est découpé en quatre sections, chacune avec une icône, son titre et son étape à droite : « Type de question » (Étape 1), « Informations principales » (Étape 2 : thème, titre, niveau, durée, points), « Propositions de réponse » (Étape 3 · MCQ) ou « Réponse attendue » (Étape 3 · SPEED), « Médias optionnels » (Étape 4 · Optionnel) | **Ajouté le 2026-12-24** (décision #331). Maquette : `.section-header`. Le groupe des propositions est nommé par le titre de sa section (`aria-labelledby`), qui remplace sa légende |
| CA-47 | Le type se choisit sur deux cartes, MCQ et SPEED, avec une icône et leur description : « 4 propositions, le maître de jeu valide la bonne réponse après le vote des joueurs. » et « Le premier joueur qui buzze a la main pour répondre oralement. » ; en édition, seule la carte du type de la question est affichée, sans bouton | **Ajouté le 2026-12-24** (décision #331). Corrige la maquette : elle dit « 2 à 6 propositions », le hub en impose 4 (CA-18). Remplace la bascule de CA-16 par deux cartes, même comportement |
| CA-48 | Sous le libellé « Titre », à droite, un compteur « n / 250 caractères » suit la frappe | **Ajouté le 2026-12-24** (décision #331). 250 est la borne du titre (`TITLE_MAX_LENGTH`, validation de CA-26) ; la maquette dit « / 200 » |
| CA-49 | Sous les propositions, une ligne d'aide dit « 4 propositions · 1 réponse correcte (C) » avec la lettre de la ligne cochée, ou « 4 propositions · aucune réponse correcte choisie » tant que rien n'est coché | **Ajouté le 2026-12-24** (décision #331). Maquette : `.choices-info` (« 4 / 6 propositions · … ») ; le « / 6 » contredit le hub |
| CA-50 | Un bouton « Annuler » à gauche du bouton de validation ramène à `/content/questions` sans aucun appel au hub, en création comme en édition | **Ajouté le 2026-12-24** (décision #331). **Réécrit le 2027-01-02** (décision #358) : une confirmation est demandée si la saisie a été modifiée (CA-61). Écartés : « Enregistrer brouillon » et « modifications non sauvegardées » (aucune donnée ni CA) |
| CA-51 | Une **photo** (JPEG, PNG ou WebP, 10 Mo au plus) est **réduite avant l'envoi** : 800 px au plus sur le grand côté (jamais agrandie), ré-encodée en JPEG de moins de 1 Mo (10⁶ octets) | **Ajouté le 2026-12-24** (`feat(questions): lighten the photo of a question before sending it`, choix d'Olivier aux cartes : 800 px, qualité décroissante, JPEG + PNG + WebP, anciennes photos laissées). Le buzzer n'affiche qu'un JPEG de base de moins de 1 Mo (firmware US-FW-020 CA-8, #324) ; le hub en accepte 10. Le fichier est toujours ré-encodé, même un petit JPEG : le canvas rend un JPEG de base, à l'endroit (EXIF), un PNG transparent sur fond blanc. Qualités essayées dans l'ordre 0,85 · 0,7 · 0,55 · 0,4 · 0,25, la première sous 1 Mo gagne ; si aucune ne passe, rien ne part et « Photo trop lourde, même réduite » s'affiche ; une image que le navigateur ne sait pas lire : « Image illisible ». Le fichier part nommé `<nom>.jpg`, typé `image/jpeg`. Le message de CA-35 devient « Seuls les fichiers JPEG, PNG ou WebP sont acceptés », l'aide de la zone « JPEG, PNG, WebP · Max 10 Mo ». Le son n'est pas touché. Les photos déjà envoyées ne sont pas relues ni réduites : on les remplace |
| CA-52 | À droite du formulaire, en création comme en édition, une colonne « Aperçu pilotage » montre la question telle que le pilotage la montrera ; elle suit chaque saisie, valide ou non | **Ajouté le 2026-12-29** (`feat(questions): preview a question as piloted`, décision #339). Les composants sont ceux du pilotage (en-tête, jauge, ligne de la question, cartes des choix, réponse attendue), à l'étroit : propositions deux par deux, une par ligne dans une colonne de moins de 380 px. La colonne reste en vue au défilement ; à 1100 px de large et au-dessous, elle passe sous le formulaire, au-dessus des boutons. Un encart dit « La question comme au pilotage, sans la table, les joueurs ni le classement. ». Maquettes : `quiz-buzzer-question-form.html`, `quiz-buzzer-question-form-speed.html` |
| CA-53 | L'aperçu n'invente aucune donnée de partie : la question s'ouvre, avec 0 vote par choix et la jauge pleine, à l'arrêt, à la durée choisie | **Ajouté le 2026-12-29** (`feat(questions): preview a question as piloted`, décision #339). Ni « Question N / total », ni nom de joueur, ni temps écoulé, ni statistiques de correction |
| CA-54 | MCQ : une bascule « Question » / « Correction » ; « Correction » montre la bonne réponse en vert et les autres atténuées | **Ajouté le 2026-12-29** (`feat(questions): preview a question as piloted`, décision #339). « Question » au départ. Sans bonne réponse cochée, aucun choix n'est marqué et l'aperçu dit « Cochez la bonne réponse pour voir la correction. » |
| CA-55 | SPEED : une bascule « Avant buzz » / « Après buzz » ; la réponse attendue se voit dans les deux états, « Après buzz » ajoute « Buzz reçu », « Le joueur répond à voix haute » et les boutons « Invalider » et « Valider », non cliquables | **Ajouté le 2026-12-29** (`feat(questions): preview a question as piloted`, décision #339). Le second état choisi le reste quand le type change |
| CA-56 | Un texte vide ou fait d'espaces a un remplaçant grisé : « L'énoncé s'affichera ici », « Choix N », « La réponse s'affichera ici » | **Ajouté le 2026-12-29** (`feat(questions): preview a question as piloted`, décision #339). Les textes s'affichent tels que le hub les gardera (espaces nettoyés, CA-26) ; en correction, le remplaçant d'une bonne réponse vide est vert comme elle ; sans thème choisi, l'étiquette du thème est absente |
| CA-57 | Si la question a une image ou un son, l'aperçu dit « Avec image », « Avec son » ; un envoi ou un retrait le met à jour aussitôt | **Ajouté le 2026-12-29** (`feat(questions): preview a question as piloted`, décision #339). Pas de vignette : le pilotage n'en montre pas |
| CA-61 | Quitter le formulaire (« Annuler », sidebar, lien, retour arrière) alors que la saisie a été modifiée ouvre la modale « Quitter sans sauvegarder ? » : « Continuer l'édition » (ou Échap) garde la page et la saisie, « Quitter quand même » va à la page demandée | **Ajouté le 2027-01-02** (`feat(routing): ask before leaving a form with unsaved changes`, décision #358). La saisie compte comme modifiée quand elle diffère de celle de l'ouverture (ou de la question lue) ; revenir à la valeur de départ n'est pas un changement. Jamais demandé après un enregistrement réussi, ni quand la page d'erreur s'impose (elle ferme une modale encore ouverte). Les médias n'en font pas partie : ils partent au hub dès qu'ils sont choisis (CA-34). Recharger ou fermer l'onglet : c'est le navigateur qui demande, avec son propre message. Même règle qu'US-ANG-011 CA-30 |

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code.

### `QuestionService` — interface publique

```typescript
@Injectable({ providedIn: 'root' })
export class QuestionService {
  // Liste paginée avec filtres (jalon : page seule, sans filtre ; aujourd'hui `list(page = 1)`)
  getAll(filters: QuestionFilters): Observable<PagedResponse<Question>>;

  // Question par ID (complète, pour l'édition ; distincte du `getById` de `Play`, #138)
  getById(id: string): Observable<Question>;

  // Création
  // Livré : `Promise<void>`, la réponse du `201` n'est pas lue (décision #209)
  create(dto: CreateQuestionDto): Promise<Question>;

  // Modification complète (PUT, réécrit le 2026-12-05, Q3 ; remplace patch())
  update(id: string, dto: CreateQuestionDto): Promise<Question>;

  // Suppression
  delete(id: string): Promise<void>;

  // Upload de média
  uploadMedia(id: string, type: 'image' | 'audio', file: File): Promise<MediaUploadResponse>;

  // Suppression de média
  deleteMedia(id: string, type: 'image' | 'audio'): Promise<void>;
}
```

### `QuestionFormComponent` — state local (Signals)

```typescript
// Mode
protected readonly mode       = signal<'create' | 'edit'>('create');
protected readonly questionId = signal<string | null>(null);

// Données du formulaire
protected readonly formType          = signal<QuestionType>('MCQ');
protected readonly formThemeId       = signal<string>('');
protected readonly formTitle         = signal<string>('');
protected readonly formChoices       = signal<[string,string,string,string]>(['','','','']);
protected readonly formCorrectAnswer = signal<string>('');
protected readonly formLevel         = signal<number>(3);
protected readonly formTimeLimit     = signal<number>(30);
protected readonly formPoints        = signal<number>(10);

// Médias (lecture seule — mis à jour par les endpoints)
protected readonly imagePath  = signal<string | null>(null);
protected readonly audioPath  = signal<string | null>(null);

// État UI
protected readonly isSubmitting  = signal(false);
protected readonly isUploading   = signal<'image' | 'audio' | null>(null);
protected readonly fieldErrors   = signal<Record<string, string>>({});
```

### Payload du PUT (édition uniquement)

Réécrit le 2026-12-05 (Q3, #206 point 3) ; remplace « Calcul du payload PATCH ». Le formulaire envoie la question entière, toujours, même sans modification (le hub répond `200` à un `PUT` identique) :

- `type` (obligatoire pour le hub, immuable : la valeur lue) ;
- `theme_id`, `title`, `correct_answer`, `level`, `time_limit`, `points` ;
- `choices` pour une MCQ seulement : **jamais** pour une SPEED (le hub répond `400`) ;
- **jamais** `id` (le hub l'accepte s'il égale l'URL, mais il n'apporte rien).

```typescript
private buildPutPayload(type: QuestionType): CreateQuestionDto {
  const common = {
    type,
    theme_id:       this.formThemeId(),
    title:          this.formTitle(),
    correct_answer: this.formCorrectAnswer(),
    level:          this.formLevel(),
    time_limit:     this.formTimeLimit(),
    points:         this.formPoints(),
  };
  return type === 'MCQ' ? { ...common, choices: this.formChoices() } : common;
}
```

### Types DTO

```typescript
export interface CreateQuestionDto {
  type:           QuestionType;
  theme_id:       string;
  title:          string;
  choices?:       [string, string, string, string];  // MCQ uniquement
  correct_answer: string;
  level:          number;
  time_limit:     number;
  points:         number;
}

export interface MediaUploadResponse {
  id:              string;
  image_path:      string | null;
  audio_path:      string | null;
  last_updated_at: string;
}
```

### Endpoints consommés

| Appel | Endpoint | US serveur |
|---|---|---|
| Liste des questions | `GET /api/v1/questions` | US-005, US-006 |
| Liste des thèmes | `GET /api/v1/themes` | US-004 |
| Question par ID | `GET /api/v1/questions/:id` | US-005 |
| Création | `POST /api/v1/questions` | US-005 |
| Modification | `PUT /api/v1/questions/:id` | US-005 |
| Suppression | `DELETE /api/v1/questions/:id` | US-005 |
| Upload média | `POST /api/v1/questions/:id/media` | US-016 |
| Suppression média | `DELETE /api/v1/questions/:id/media/:type` | US-016 |

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Liste paginée des questions (filtres serveur hors jalon) | Recherche full-text dans les titres (YAGNI) |
| Filtres : thème, type, niveau (plage), points (plage) | Filtres time_limit (non exposés dans l'UI — YAGNI) |
| Création MCQ et SPEED avec validation complète | Modification du type après création (immuable côté serveur) |
| Édition via `PUT` (question entière, réécrit le 2026-12-05, Q3) | Édition via `PATCH` (US-007, repoussée) |
| Upload image (jpeg ≤ 10 Mo, hub #194) | Redimensionnement d'image (YAGNI) |
| Upload audio (wav ≤ 10 Mo, hub #194) | Prévisualisation audio inline (YAGNI) |
| Suppression avec gardes `QUESTION_IN_QUIZ` et `QUESTION_IN_GAME` | Suppression en lot (YAGNI) |
| `ConfirmDialogComponent` pour suppression et suppression de média | Historique des modifications (YAGNI) |
| Tests unitaires et d'intégration (couverture ≥ 70 %) | Déploiement / CI-CD |
| Contrôles de la maquette : liste « Thème », zone « Titre », curseurs du design system § 9 avec repères, case carrée « Bonne réponse » (CA-41 à CA-43) | Croix de suppression et « Ajouter une proposition » (4 propositions imposées par le hub) |
| Aperçu de la question comme au pilotage (CA-52 à CA-57) | Formulations équivalentes d'une SPEED (le hub n'a pas ce champ) |

---

## 🔍 Points de vigilance

### Filtre de plage niveau et points — exclusivité côté serveur

Le serveur refuse la combinaison simultanée de `level` (valeur exacte) et `level_min`/`level_max`. Angular n'expose que les filtres de plage (`level_min`, `level_max`) — jamais `level` exact — pour éviter tout conflit. Si les deux bornes de plage sont vides, aucun paramètre de niveau n'est envoyé.

### Validation locale des médias avant upload

La validation de taille (≤ 10 Mo) et de type MIME doit être effectuée côté Angular **avant** l'envoi du fichier. Elle ne remplace pas la validation serveur mais améliore l'expérience utilisateur en évitant un aller-retour réseau pour des erreurs prévisibles. La validation MIME côté Angular repose sur `file.type` (navigateur) — moins fiable que la détection côté serveur, mais suffisante comme première barrière.

### Upload désactivé en mode création

L'upload est lié à `POST /api/v1/questions/:id/media` qui requiert un `id` existant. En mode création, la question n'existe pas encore — les zones de dépôt sont donc désactivées jusqu'après la soumission réussie du formulaire. Si le maître de jeu souhaite ajouter un média immédiatement après la création, il est redirigé vers la liste ; il peut ensuite rouvrir la question en édition.

### PUT — toujours émis

Réécrit le 2026-12-05 (#206 point 3) ; remplace « PATCH — ne pas envoyer un payload vide ». Le `PUT` est émis même si rien n'a changé : le hub répond `200` sans toucher `last_updated_at`, et le toast « Question mise à jour » s'affiche (CA-31). Plus de toast « Aucune modification détectée ».

### Cohérence des choix et de la bonne réponse MCQ

La validation croisée `correct_answer ∈ choices` est effectuée côté Angular au moment de la soumission. Elle l'est aussi côté serveur — les deux niveaux de validation sont indépendants. La case radio indiquant la bonne réponse doit rester synchronisée avec la valeur textuelle du choix sélectionné : si l'utilisateur modifie le texte d'un choix après avoir coché sa case radio, Angular doit mettre à jour `formCorrectAnswer` pour refléter la nouvelle valeur.

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [US-ANG-001 — Initialisation](US-ANG-001-init-session.md) | `AuthService`, `WebSocketService` |
| [US-005 — CRUD questions (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-005-crud-questions.md) | Endpoints POST, GET, PUT, DELETE |
| [US-006 — Filtrage avancé (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-006-questions-filtrage.md) | Paramètres de filtrage |
| [US-007 — PATCH questions (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-007-questions-patch.md) | Sémantique JSON Merge Patch (repoussée, Q3) |
| [Jalon « Préparer ses quiz »](JALON-preparer-quiz.md) | Tranches et réécritures du 2026-12-05 |
| [US-016 — Upload médias (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-016-media-upload-questions.md) | Endpoints upload et suppression |

---

**Dernière mise à jour** : 2027-01-02 (`feat(routing): ask before leaving a form with unsaved changes`, CA-61, CA-50 réécrit) ; avant : 2026-12-29 (`fix(questions): show a message when themes fail to load`, CA-58 à CA-60, CA-13 complété) ; avant : 2026-12-29 (`feat(questions): preview a question as piloted`, CA-52 à CA-57) ; avant : 2026-12-24 (`feat(questions): lighten the photo of a question before sending it`, CA-51, CA-35 précisé) ; avant : 2026-12-24 (`feat(questions): align the question form with the mockup`, CA-45 à CA-50) ; avant : 2026-12-22 (`fix(questions): stop checking an answer by default`, CA-20, CA-26, CA-40)
**Statut** : Partiellement implémentée. CA-61 livré le 2027-01-02 par `feat(routing): ask before leaving a form with unsaved changes` (décision #358 ; prouvé en jsdom et par `e2e/unsaved-changes.spec.ts` contre le vrai hub). CA-58 à CA-60 livrés le 2026-12-29 par `fix(questions): show a message when themes fail to load` (décision #340 ; prouvés en jsdom et par `e2e/question-themes.spec.ts` contre le vrai hub). CA-52 à CA-57 livrés le 2026-12-29 par `feat(questions): preview a question as piloted` (décision #339 ; `QuestionPreview`, prouvés en jsdom et par `e2e/question-preview.spec.ts` contre le vrai hub). CA-45 à CA-50 livrés le 2026-12-24 par `feat(questions): align the question form with the mockup` (décision #331 ; prouvés en jsdom, rendu vu dans Chrome 1440 × 900 contre le hub réel, jamais par Olivier). Avant : (jalon « Préparer ses quiz » : tranches 1 à 4 livrées) : CA-1 à CA-3 (le 2026-11-26, `feat(questions): list the questions with their total`, décisions #120 à #123 ; `QuestionService.list()`, `QuestionList` dans `features/questions/question-list.ts`, route `/content/questions` sous `content`), CA-8 et CA-9 (le 2026-12-05, `feat(questions): page through the questions`, décision #208, repli sur la dernière page de CA-9 livré par #211 ; `QuestionService.list(page)`, `Paginator` branché). CA-13, CA-16, CA-18 à CA-29 (le 2026-12-05, `feat(questions): create a question`, décision #209 ; `QuestionForm` dans `features/questions/question-form.ts`, route `/content/questions/new`, `QuestionService.create`, bouton « Nouvelle question »). CA-10, CA-14, CA-15, CA-17, CA-30 à CA-32 (le 2026-12-05, `feat(questions): edit a question`, décision #210 ; `QuestionService.read` et `update`, `QuestionForm` en mode édition sur `/content/questions/:id`, crayon des cartes). Vérifié dans `src/app` le 2026-12-05 (`86cd8fa`, relevé antérieur à la tranche 3) : `Paginator` existe (`shared/ui/paginator`, créé pour la liste des parties, #193 ; branché sur `QuestionList` le 2026-12-05) ; `ConfirmationService` est appelé par la liste des parties ; `QuestionService.getById` ne rend que `correct_answer` (`Play`, #138). CA-11 et CA-12 (le 2026-12-05, `feat(questions): delete a question`, décision #211 ; `QuestionService.delete`, corbeille des cartes, repli de CA-9 ; comportement face au vrai hub (`409`) attendu du smoke de la tranche 4). Hors jalon : filtres (CA-4 à CA-7) et médias (CA-33 à CA-39). Les médias (CA-33 à CA-39) sont livrés le 2026-12-22 par `feat(questions): add an image or a sound to a question` (voir la note au-dessus de CA-33).
**Sprint** : 2
