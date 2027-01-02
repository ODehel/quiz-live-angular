# US-ANG-011 — Composer un quiz

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** composer un quiz (lui donner un nom, cocher des questions dans la liste de toutes mes questions, régler leur ordre) puis le modifier plus tard,
> **afin de** préparer mes quiz depuis Angular, sans passer par le script `scripts/seed-first-quiz.ps1`.

> **Rédigée le 2026-12-06** (`docs(specs): write US-ANG-011, compose a quiz`, décision #213) à partir du cadrage du 2026-12-05 ([JALON-preparer-quiz.md](JALON-preparer-quiz.md), Q5, Q8, Q10, décisions #202 et #206) : **cases à cocher** sur la liste complète des questions, **ordre des clics**, **boutons ↑ / ↓**, compteur **« N / 10 minimum »**, **pas de glisser-déposer** (ni `@angular/cdk/drag-drop`). Les cas que le jalon laissait à cette session (§ 5) sont réglés ici : nom au préremplissage (CA-2), question hors de la page de 100 (CA-11, CA-12, réécrits le 2027-01-02, #360), `409 QUIZ_ALREADY_EXISTS` (CA-17, CA-23), moins de 10 questions (CA-10, CA-15). **Aucun CA n'est une règle tranchée par Olivier hors du cadrage ci-dessus** : le reste est choix de l'agent, à challenger (#213).

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `QuizService` ≥ 80 %. Couverture `QuizFormComponent` ≥ 70 %.

> **Tranches** ([jalon § 5](JALON-preparer-quiz.md)) : la tranche 6 `feat(quizzes): compose a new quiz` livre la création (CA-1, 4 à 20, 25, 26 et le bouton « Nouveau quiz » de CA-27) ; la tranche 7 `feat(quizzes): edit a quiz` livre l'édition (CA-2, 3, 21 à 24 et le crayon de CA-27), après la tranche hub 2 (`PUT` et `DELETE` d'un quiz répondent `405` aujourd'hui). CA-4 couvre les deux modes.

---

### Ouverture du formulaire — `QuizFormComponent`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | En mode création (`/content/quizzes/new`), `GET /api/v1/questions?page=1&limit=100` est appelé, puis les pages suivantes s'il y en a (CA-12) | Formulaire vide : nom vide, aucune question cochée. « Chargement... » est affiché tant que toutes les questions ne sont pas arrivées |
| CA-2 | En mode édition (`/content/quizzes/:id`), `GET /api/v1/quizzes/:id` et la lecture des questions (CA-1, CA-12) sont lancés en parallèle | Formulaire prérempli : le nom du quiz, et la sélection dans l'**ordre** de `question_ids`. Un formulaire vide ne s'affiche jamais avant la fin des deux lectures |
| CA-3 | En mode édition, si la lecture du quiz échoue (`404`, `400 INVALID_UUID` traité comme `404`, ou toute autre erreur) | Navigation vers `/content/quizzes` avec le toast d'erreur « Le quiz n'a pas pu être ouvert » ; pas de formulaire vide trompeur (même règle que US-ANG-003 CA-15) |
| CA-4 | Si la lecture des questions échoue, quelle que soit la page (création ou édition) | Navigation vers `/content/quizzes` avec le toast d'erreur « Les questions n'ont pas pu être chargées » |
| CA-5 | Si le hub ne compte aucune question (`total` = 0) | Message « Aucune question : créez-en d'abord » avec un lien vers `/content/questions/new` ; compteur à « 0 / 10 minimum » ; un clic sur le bouton d'envoi ne lance aucune requête (CA-15) |

---

### Choix et ordre des questions

| # | Critère | Résultat attendu |
|---|---|---|
| CA-6 | Le panneau « Questions disponibles » liste toutes les questions chargées, dans l'ordre du hub (plus récentes d'abord) | Une ligne par question : case à cocher dont le libellé est le titre, type (`MCQ` / `SPEED`), niveau (points colorés, `level-dots` de `features/questions`). Ni recherche ni pagination à l'écran (Q8) ; thème et type filtrent la liste (CA-31) |
| CA-7 | Cocher une question l'ajoute **à la fin** de la sélection (ordre des clics) ; la décocher la retire | Les autres questions gardent leur ordre relatif ; recocher une question la remet à la fin |
| CA-8 | Le panneau « Questions du quiz » liste la sélection dans son ordre | Une ligne par question : rang (1, 2, …), titre, type, boutons « ↑ » (`aria-label` « Monter … »), « ↓ » (« Descendre … ») et « Retirer » (« Retirer … ») ; « ↑ » est désactivé sur la première ligne, « ↓ » sur la dernière ; « Retirer » équivaut à décocher |
| CA-9 | « ↑ » et « ↓ » échangent la question avec sa voisine | L'ordre du tableau `selectedQuestionIds` (signal) est la **source de vérité unique** : jamais lu depuis le DOM ; c'est exactement l'ordre envoyé dans `question_ids` (US-008 CA-9 du hub). Aucun glisser-déposer |
| CA-10 | Un compteur « N / 10 minimum » est toujours visible (N = questions du quiz) | Tant que N < 10 il est neutre ; après un clic sur le bouton d'envoi avec N < 10 il passe en erreur ; dès que N ≥ 10 il est en succès. Aucun plafond maximal (le hub n'en a pas) |
| CA-11 | En édition, une question du quiz **que le hub n'a pas listée** (supprimée ou décalée pendant la lecture) | Elle reste dans « Questions du quiz » : ligne « Question introuvable », sans type, avec « ↑ », « ↓ » et « Retirer » ; elle est envoyée dans `question_ids` tant qu'elle n'est pas retirée. **Aucun retrait silencieux** au `PUT`. **Réécrit le 2027-01-02** (décision #360) : avant, toute question au-delà des 100 plus récentes était dans ce cas, sous le titre « Question hors des 100 plus récentes » |
| CA-12 | Si le hub a plus de 100 questions (`total_pages` > 1) | Les pages suivantes sont lues aussi, et toutes les questions sont proposées et cochables, dans l'ordre du hub. **Réécrit le 2027-01-02** (`fix(quizzes): reach questions beyond the first hundred`, décision #360, choix d'Olivier) : avant, seules les 100 plus récentes l'étaient, avec l'avis « Les 100 questions les plus récentes sont proposées, sur N » |

---

### Nom du quiz

| # | Critère | Résultat attendu |
|---|---|---|
| CA-13 | Le nom est normalisé avant validation : `trim` et réduction des espaces multiples (US-008 CA-2 du hub) | « `  Soirée   famille ` » devient « Soirée famille » ; le nom envoyé est le nom normalisé |
| CA-14 | Le nom suit les règles du hub (US-008 CA-3) : 3 à 40 caractères, majuscule initiale, lettres, chiffres, espaces, apostrophes et tirets seulement, dernier caractère lettre ou chiffre (`/^[\p{Lu}][\p{L}\p{N} '\-]{1,38}[\p{L}\p{N}]$/u`) | Message inline sous le champ, dès que le champ a été touché ou après un clic sur le bouton d'envoi : « Le nom doit faire entre 3 et 40 caractères », sinon « Le nom doit commencer par une majuscule », sinon « Lettres, chiffres, espaces, apostrophes et tirets seulement ; le nom finit par une lettre ou un chiffre » (un seul message à la fois, dans cet ordre) |

---

### Soumission — création (tranche 6)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-15 | Un clic sur « Créer le quiz » déclenche la validation complète avant tout appel réseau | Si le nom est invalide ou N < 10 : tous les messages sont montrés (CA-10, CA-14), aucun appel HTTP |
| CA-16 | Si valide, `POST /api/v1/quizzes` est appelé avec `{ name, question_ids }` et rien d'autre (le hub refuse les champs inconnus, `UNKNOWN_FIELDS`) | `201` : navigation vers `/content/quizzes` avec le toast « Quiz créé ». La réponse n'est pas lue : statut et `error` seuls (#206 point 12) |
| CA-17 | En cas de `409 QUIZ_ALREADY_EXISTS` | Message inline « Ce nom existe déjà » sous le champ nom, jusqu'à la frappe suivante dans ce champ ; ni navigation, ni toast ; le formulaire reste ouvert. Le code est lu dans `error` du corps (`hubCodeOf`, `core/hub/hub-code`), pas dans `status` |
| CA-18 | En cas de `404 QUESTION_NOT_FOUND` (une question a été supprimée entre la lecture et l'envoi) | Toast d'erreur « Une question du quiz n'existe plus, rechargez la page » ; le formulaire reste ouvert, la liste n'est pas relue |
| CA-19 | Pour toute autre erreur (`400`, `5xx`, réseau) | Toast d'erreur « Erreur serveur, réessayez » (4 s) ; le formulaire reste ouvert, rien n'est perdu |
| CA-20 | Un seul envoi à la fois | Un second clic pendant la requête n'en lance pas de deuxième |

---

### Soumission — édition (tranche 7)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-21 | Un clic sur « Enregistrer les modifications » déclenche la même validation (CA-15) puis `PUT /api/v1/quizzes/:id` avec `{ name, question_ids }` | Le quiz entier est envoyé, jamais `id`, **toujours émis même sans modification** (le hub répond `200` à un `PUT` identique, US-008 CA-31). La réponse n'est pas lue |
| CA-22 | En cas de `200` | Navigation vers `/content/quizzes` avec le toast « Quiz mis à jour » (affiché aussi sans modification) |
| CA-23 | En cas de `409 QUIZ_ALREADY_EXISTS` (renommage vers un nom pris) | Comme CA-17 |
| CA-24 | En cas de `404 NOT_FOUND` (quiz supprimé entre-temps), `404 QUESTION_NOT_FOUND` ou toute autre erreur | `QUESTION_NOT_FOUND` : CA-18 ; les autres : toast « Erreur serveur, réessayez », sans navigation (précédent #206 point 8) |

---

### Navigation et accès

| # | Critère | Résultat attendu |
|---|---|---|
| CA-25 | Le bouton « Annuler » navigue vers `/content/quizzes` | Aucune requête. **Réécrit le 2027-01-02** (décision #358) : une confirmation est demandée si la composition a été modifiée (CA-30) ; avant, les changements étaient perdus sans rien dire |
| CA-26 | Les routes `/content/quizzes/new` puis `/content/quizzes/:id` sont enfants de `content` | Sous `noActiveGameGuard` comme les autres pages de Contenu ; `new` est déclarée **avant** `:id` |
| CA-27 | La liste des quiz propose l'entrée du formulaire | Bouton « Nouveau quiz » (US-ANG-004 CA-9, route `new`) avec la tranche 6 ; crayon de chaque card (US-ANG-004 CA-8, route `:id`) avec la tranche 7 |
| CA-28 | Le champ « Nom » du formulaire de quiz en erreur est relié à son message d'erreur inline | Le champ porte `aria-describedby`, dont la valeur est l'identifiant du message affiché sous lui ; l'attribut est posé exactement quand le message s'affiche (même condition que `aria-invalid`) et absent sinon. **Ajouté le 2026-12-12** |
| CA-29 | La case à cocher de chaque question de la banque (CA-6, CA-7) a l'apparence de la case carrée `.choice-checkbox` de la maquette, cochée en violet | **Ajouté le 2026-12-13** (choix d'Olivier aux cartes de la porte 1 de `feat(ui): align the form controls with the mockup`, décision #271). Case à cocher native gardée (libellé, clavier) ; carré de 22 px, bord 2 px `--border-default`, rayon 6 px ; cochée : fond et bord `--accent-primary`, coche blanche de 12 px (la maquette du formulaire de question la colore en vert pour la bonne réponse). Non repris : les cartes de banque avec bouton « + » de `quiz-buzzer-quiz-composer.html` (dette, #271). **Implémenté le 2026-12-13** (`feat(ui): align the form controls with the mockup`, décision #271) : `quiz-form.spec.ts`, `styles.spec.ts` ; vu dans un navigateur (capture de la PR) |
| CA-30 | Quitter le formulaire (« Annuler », sidebar, lien, retour arrière) alors que le nom, les questions choisies ou leur ordre ont été modifiés ouvre la modale « Quitter sans sauvegarder ? » | **Ajouté le 2027-01-02** (`feat(routing): ask before leaving a form with unsaved changes`, décision #358). La saisie compte comme modifiée quand elle diffère de celle de l'ouverture (ou de la question lue) ; revenir à la valeur de départ n'est pas un changement. Mêmes règles, mêmes textes qu'US-ANG-003 CA-61 |
| CA-31 | Au-dessus de la liste « Questions disponibles », une liste déroulante « Tous les thèmes » / un thème par nom et une bascule « Tous » / « MCQ » / « SPEED » (`aria-pressed`) | Filtrage dans l'appli, sur les questions déjà chargées (CA-12), thème et type combinés ; aucun appel au hub. Les filtres ne masquent que la banque : la sélection, le compteur et le panneau « Questions du quiz » ne changent pas, et une question cochée puis masquée redevient cochée quand elle réapparaît. Si rien ne correspond : « Aucune question ne correspond à ces filtres. » (sans la note « créez-en d'abord », réservée au hub vide). Les thèmes sont lus une fois, à l'ouverture ; s'ils ne peuvent pas l'être, le formulaire s'ouvre quand même, sans la liste des thèmes (la bascule de type reste). Pas de recherche par titre (choix d'Olivier, 2027-01-02) |

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code. Le composant suit le précédent de `QuestionForm` (`features/questions/question-form.ts`) : signaux, `ActivatedRoute.snapshot.paramMap` pour distinguer création et édition, `ToastService`, `hubCodeOf`.

### `QuizService` — ajouts

```typescript
// Existant : list(), getAll(filters), getById(id).
// getById rend désormais le nom en plus de `question_ids` (tranche 7) ; `Play` ne lit que `question_ids`.
getById(id: string): Observable<QuizDetail>;   // { name, question_ids }

// Réponses non lues (#206 point 12) ; le refus du hub remonte tel quel, le composant lit son code avec `hubCodeOf`.
create(dto: CreateQuizDto): Promise<void>;                // POST /api/v1/quizzes
update(id: string, dto: CreateQuizDto): Promise<void>;    // PUT /api/v1/quizzes/:id (tranche 7)
```

### `QuestionService` — lecture pour le formulaire

```typescript
// Toutes les questions, par pages de 100 (#360) ; distincte de `list(page)` (20 par page, avec thèmes et médias)
// pour ne pas changer ce que reçoit `QuestionList`.
listForQuiz(): Observable<QuizBankQuestion[]>;

export interface QuizBankQuestion {
  id: string;
  title: string;
  type: QuestionType;   // 'MCQ' | 'SPEED'
  level: number;        // 1 à 5
}
```

### `QuizFormComponent` — état local (signaux)

```typescript
// Mode : `quizId` null = création
private readonly quizId = inject(ActivatedRoute).snapshot.paramMap.get('id');

protected readonly bank = signal<QuizBankQuestion[] | null>(null);   // toutes les questions (CA-12)
protected readonly name = signal('');
// Source de vérité de l'ordre (CA-9) ; peut contenir des ids absents de `bank` (CA-11)
protected readonly selectedQuestionIds = signal<string[]>([]);
protected readonly count = computed(() => this.selectedQuestionIds().length);   // CA-10
```

### Types

```typescript
export interface QuizDetail {
  name: string;
  question_ids: string[];
}

export interface CreateQuizDto {
  name: string;           // normalisé (CA-13)
  question_ids: string[]; // dans l'ordre de la sélection
}
```

### Endpoints consommés

| Appel | Endpoint | US serveur |
|---|---|---|
| Questions du formulaire (toutes les pages, de 100 chacune) | `GET /api/v1/questions?page=N&limit=100` | US-005 (liste), plafond `limit` ≤ 100 |
| Quiz par ID (édition) | `GET /api/v1/quizzes/:id` | US-008 (CA-24 à CA-26) |
| Création | `POST /api/v1/quizzes` | US-008 (CA-1 à CA-14) |
| Modification | `PUT /api/v1/quizzes/:id` | US-008 (CA-27 à CA-35 ; tranche hub 2) |

### Fichiers produits

| Fichier | Rôle |
|---|---|
| `src/app/features/quizzes/quiz-form.ts` (`.html`, `.scss`) | Composant du formulaire (nom indicatif, convention de `features/`) |
| `src/app/features/quizzes/quiz-form.spec.ts` | Tests du composant |
| `src/app/shared/domain/quiz-name/quiz-name.ts` (`.spec.ts`) | Fonctions pures : nom normalisé et sa validation (CA-13, CA-14), sur le modèle de `question-fields.ts` |
| `src/app/core/quizzes/quiz.service.ts` (`.spec.ts`) | `create`, `update`, `getById` (nom) |
| `src/app/core/questions/question.service.ts` (`.spec.ts`) | `listForQuiz` |
| `src/app/app.routes.ts` | Routes `quizzes/new` et `quizzes/:id` (CA-26) |
| `src/app/features/quizzes/quiz-list.*` | Bouton « Nouveau quiz » (tranche 6) et crayon (tranche 7) |

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Formulaire de création et d'édition d'un quiz (nom, cases à cocher, ordre des clics, ↑ / ↓, compteur « N / 10 minimum ») | Glisser-déposer et `@angular/cdk/drag-drop` (écartés, Q5) |
| Toutes les questions du hub (CA-12), filtrées par thème et par type (CA-31) | Recherche par titre et pagination de la banque (Q2, Q8) |
| Conservation d'une question du quiz que le hub n'a pas listée (CA-11) | |
| `POST` et `PUT` d'un quiz, erreurs `QUIZ_ALREADY_EXISTS` et `QUESTION_NOT_FOUND` | Statistiques de la maquette (durée estimée, points totaux, composition par niveau, « bon équilibre »), « Lancer une partie », « Paramètres », pastille « Brouillon » (YAGNI) |
| Routes `/content/quizzes/new` et `/content/quizzes/:id`, garde de sortie (CA-30) | Brouillon enregistré |
| Tests unitaires (couverture ≥ 70 %) | Suppression d'un quiz (US-ANG-004 CA-10 à 12, tranche 8) |

---

## 🔍 Points de vigilance

### L'ordre vient du signal, jamais du DOM

`selectedQuestionIds` est le seul état de l'ordre (CA-9) ; la liste « Questions du quiz » et le corps du `POST` / `PUT` en sont dérivés. Reprend la règle de `PLAN-IMPLEMENTATION-ANGULAR.md` (`QuizFormComponent` et l'ordre des questions).

### Les pages de questions

Le hub rend 100 questions au plus par page, des plus récentes aux plus anciennes. La première page dit combien il y en a (`total_pages`) ; les autres sont lues ensemble et remises dans l'ordre. Une seule page en échec fait échouer la lecture (CA-4) : une liste incomplète ne se verrait pas.

### Maquette `quiz-buzzer-quiz-composer.html`

La maquette montre deux panneaux « Banque de questions » et « Composition », avec recherche, filtres (thème et type repris, CA-31), glisser-déposer, barre de statistiques, pastille « Brouillon », « Paramètres » et « Lancer une partie ». Seule la structure à deux panneaux est reprise ; le reste est hors périmètre (tableau ci-dessus). Écart noté, maquette non modifiée (précédent #206 point 7).

### Le lien « créez d'abord un quiz »

US-ANG-006 CA-17 renvoie vers `/content/quizzes/new` : le lien devient valide avec la tranche 6, sans changement de code de `GameCreate` (la route existe alors).

### Modification pendant une partie

Aucune garde côté hub (Q7, #203) : `noActiveGameGuard` couvre les routes du formulaire, aussi après un rechargement en pleine partie (#356).

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [Jalon « Préparer ses quiz »](JALON-preparer-quiz.md) | Cadrage, tranches 6 et 7 |
| [US-ANG-003 — Gestion des questions](US-ANG-003-gestion-questions.md) | `QuestionForm`, précédent du formulaire |
| [US-ANG-004 — Liste des quiz](US-ANG-004-liste-quiz.md) | `QuizService`, boutons « Nouveau quiz » et crayon |
| [US-ANG-006 — Liste des parties et création](US-ANG-006-liste-parties-creation.md) | CA-17, lien vers `/content/quizzes/new` |
| [US-008 — CRUD quiz (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-008-quiz-crud.md) | Endpoints et contrat API |
| [Maquette de composition](../quiz-buzzer-quiz-composer.html) | Structure à deux panneaux (reprise partielle) |

---

**Dernière mise à jour** : 2027-01-02 (`docs(specs): bring the story statuses up to date`)
**Statut** : Implémentée : CA-1 à CA-30. Prouvée en unitaire ; la lecture de toutes les questions et la sortie du formulaire le sont aussi contre le vrai hub (`e2e/quiz-many-questions.spec.ts`, `unsaved-changes.spec.ts`).
**Sprint** : 3
