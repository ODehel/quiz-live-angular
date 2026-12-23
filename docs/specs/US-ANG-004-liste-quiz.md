# US-ANG-004 — Liste des quiz

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** lister les quiz existants sous forme de cards avec leur nom, leur nombre de questions et leurs dates, paginer, et supprimer un quiz,
> **afin de** retrouver et gérer rapidement mes quiz avant de créer une partie.

> **Énoncé réécrit le 2026-12-05** ([JALON-preparer-quiz.md](JALON-preparer-quiz.md), Q9, décisions #202 et #205) : ni résumé par niveau et par type (CA-3), ni filtre par nom (CA-5, CA-6) à cette date : le filtre est livré depuis `feat(quizzes): search quizzes by name`, le résumé par niveau depuis `feat(quizzes): show the questions of each quiz by level`. La création et l'édition d'un quiz relèvent d'[US-ANG-011 « composer un quiz »](US-ANG-011-composer-quiz.md) (rédigée le 2026-12-06, Q5), sans glisser-déposer.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `QuizService` ≥ 80 %. Couverture `QuizListComponent` ≥ 70 %.

---

### Chargement initial

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | Au chargement, `GET /api/v1/quizzes?page=1&limit=20` est appelé | La liste des quiz est affichée sous forme de cards |
| CA-2 | Chaque card affiche le nom du quiz et le nombre total de questions (`question_summary.total`) | Informations visibles sans interaction. **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), Q9, #205) : nom, `question_summary.total` et dates (CA-14, CA-15) ; `by_level` est lu depuis CA-3 (livré). Tranche 5 |
| CA-3 | Chaque card affiche le résumé des questions par niveau avec les badges MCQ et SPEED (`question_summary.by_level`) | Les niveaux sans questions ne sont pas affichés. **Repoussé le 2026-12-05** (#205), **livré** par `feat(quizzes): show the questions of each quiz by level` (#328) : un badge par niveau non vide, « N2 · 3 MCQ · 1 SPEED » (un type n'est nommé que s'il a des questions), dans l'ordre N1 à N5, coloré par `--level-1` à `--level-5` ; un quiz sans question n'a aucun badge, seulement « 0 question ». Choix d'Olivier : la barre de composition de la maquette n'est pas reprise |
| CA-4 | Le total de résultats retourné par le serveur (`total`) est affiché en badge à côté du titre | Mis à jour à chaque requête |

### Filtrage par nom

| # | Critère | Résultat attendu |
|---|---|---|
| CA-5 | La saisie dans le champ de recherche déclenche un appel `GET /api/v1/quizzes?name=<valeur>` | Filtrage 100 % côté serveur — recherche insensible à la casse, contient. **Livré** (`feat(quizzes): search quizzes by name`, décision d'Olivier) : l'appel part 300 ms après la dernière frappe ; le texte est rogné avant l'envoi (le hub garde les blancs) ; le champ vide n'envoie pas `name` ; chaque changement de texte revient à la page 1 et le changement de page garde le texte ; sans résultat, « Aucun quiz ne correspond à cette recherche. » remplace « Aucun quiz » |
| CA-6 | Le bouton "Réinitialiser" remet le filtre à vide et relance `GET /api/v1/quizzes` sans paramètre `name` | Appel sans query param de filtrage. **Livré** : le bouton « Réinitialiser » est toujours visible (choix d'Olivier), agit sans attendre les 300 ms et annule une frappe en attente |

### Pagination

| # | Critère | Résultat attendu |
|---|---|---|
| CA-7 | `PaginatorComponent` est affiché si `total_pages > 1`, masqué sinon | Conforme à `{ page, total_pages }` de la réponse serveur. Le `Paginator` existant (`shared/ui/paginator`) ; tranche 5 |

### Actions sur une card

| # | Critère | Résultat attendu |
|---|---|---|
| CA-8 | Le bouton d'édition (crayon) navigue vers `/content/quizzes/:id` | Le formulaire se charge en mode édition ([US-ANG-011](US-ANG-011-composer-quiz.md), CA-2, 27). Affiché avec la tranche 7, pas avant (#206 point 15) ; livré le 2026-12-06 (#215) |
| CA-9 | Le bouton "Nouveau quiz" navigue vers `/content/quizzes/new` | Le formulaire se charge en mode création ([US-ANG-011](US-ANG-011-composer-quiz.md), CA-1, 27). Affiché avec la tranche 6, pas avant (#206 point 15) |
| CA-10 | Le bouton de suppression (corbeille) ouvre `ConfirmDialogComponent` avec le nom du quiz | La confirmation est requise avant tout appel réseau. Affiché avec la tranche 8. **Livré le 2026-12-06** (décision #216) : l'ordre est « clic sur la corbeille, lecture de `GET /games` (CA-11), dialogue, `DELETE` » ; la confirmation précède donc tout appel de **suppression**, pas toute lecture (la lecture de CA-11 doit précéder le dialogue qui affiche N) ; le nom du quiz est dans le message du dialogue |
| CA-11 | Après confirmation, `DELETE /api/v1/quizzes/:id` est appelé | En cas de `204` : la liste est rechargée avec toast "Quiz supprimé". **Réécrit le 2026-12-05** ([jalon « Préparer ses quiz »](JALON-preparer-quiz.md), Q6, #204) : à la confirmation (CA-10), une seule page `GET /api/v1/games?page=1&limit=100` est lue et N = nombre de parties dont `quiz_id` est celui du quiz ; le dialogue dit « Supprimer le quiz et ses N parties terminées ? », ou « Supprimer le quiz ? » si N = 0. Au-delà de 100 parties, N peut être sous-estimé (dette « la 101e partie »). Le hub supprime ces parties en cascade (US-008 CA-39). **Tranché et livré le 2026-12-06** (#216) : si `GET /games` échoue, toast d'erreur « Le quiz n'a pas pu être supprimé », aucun dialogue, aucune suppression ; N compte tous les `quiz_id` égaux, une partie active comprise (le hub refuse alors par CA-12, le dialogue l'annonce comme « terminée » à tort) ; accord : « Supprimer le quiz et sa partie terminée ? » si N = 1, « … ses N parties terminées ? » si N > 1 ; la page courante est gardée au rechargement, repli sur la dernière page si elle devient vide (comme `QuestionList`) |
| CA-12 | En cas de `403 QUIZ_IN_USE` : un message d'erreur explicite "Ce quiz est utilisé par une partie active" est affiché | Pas de rechargement de la liste. Gardé le 2026-12-05 (#206 point 11) ; **livré le 2026-12-06** (#216) : le code est lu dans `error` du corps (`hubCodeOf`), tout autre échec donne « Le quiz n'a pas pu être supprimé ». **Vérifié dans le code du hub** (main `7295620`) : `QUIZ_IN_USE` dans `src/common/error-codes.ts` l.32, `quiz-route.ts` l.93 rend `403 {status, error: 'QUIZ_IN_USE', message}` ; `DELETE` répond `204` ; jamais appelé en vrai, smoke d'Olivier attendu |

### État vide et erreurs

| # | Critère | Résultat attendu |
|---|---|---|
| CA-13 | Si aucun quiz en base, le message "Aucun quiz" est affiché | Pas de cards, bouton de création toujours visible |
| CA-14 | Chaque card affiche la date de création du quiz | Format : "aujourd'hui", "hier", ou date locale (fr-FR) |
| CA-15 | Si `last_updated_at` est non null, la date de dernière modification est affichée | Si null, seule la date de création est visible |
| CA-16 | Un état de chargement est affiché pendant la récupération des données | Texte "Chargement..." visible |
| CA-17 | Plusieurs quiz sont affichés en grille responsive de cards | Grille `auto-fill` avec `minmax(320px, 1fr)` |
| CA-18 | En cas d'erreur réseau au chargement, un toast d'erreur est affiché | Message "Erreur lors du chargement" |

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code.

### `QuizService` — interface publique

```typescript
@Injectable({ providedIn: 'root' })
export class QuizService {
  // Liste paginée (sans filtre par nom, Q9) ; distincte de `list()`, l'index { id, name } des 100 plus récents
  // qu'appellent `GameCreate`, `GameList` et `LatestGames`
  getAll(filters: QuizFilters): Observable<PagedResponse<Quiz>>;

  // Quiz par ID (pour édition — US-ANG-011, tranche 7) ; aujourd'hui `question_ids` seuls, lu par `Play`
  getById(id: string): Observable<QuizDetail>;

  // Compteur (pour dashboard, US-ANG-002 CA-2 : hors jalon)
  getCount(): Observable<number>;

  // Création (US-ANG-011) : la réponse n'est pas lue, statut et `error` seuls (#206 point 12)
  create(dto: CreateQuizDto): Promise<void>;

  // Modification complète (US-ANG-011, après la tranche hub 2) : réponse non lue
  update(id: string, dto: CreateQuizDto): Promise<void>;

  // Suppression
  delete(id: string): Promise<void>;
}
```

### Types — dans `core/quizzes/quiz.service.ts` (pas de `core/models/`)

```typescript
// Questions d'un niveau par type
export interface LevelCounts {
  MCQ: number;
  SPEED: number;
}

// `by_level` : clés "1" à "5", toujours les cinq niveaux, vides compris (CA-3, hub US-008 CA-19)
export interface QuizQuestionSummary {
  total: number;
  by_level: Record<string, LevelCounts>;
}

export interface Quiz {
  id: string;
  name: string;
  created_at: string;
  last_updated_at: string | null;
  question_summary: QuizQuestionSummary;
}

export interface QuizDetail {
  id: string;
  name: string;
  question_ids: string[];
  created_at: string;
  last_updated_at: string | null;
}

export interface QuizFilters {
  page: number;
  limit: number;
}

export interface CreateQuizDto {
  name: string;
  question_ids: string[];
}

// `QuizCreateResponse` retiré : la réponse d'un POST ou PUT n'est pas lue (#206 point 12)
```

### Endpoints consommés

| Appel | Endpoint | US serveur |
|---|---|---|
| Liste des quiz | `GET /api/v1/quizzes` | US-008 (CA-15 à CA-23) |
| Parties du quiz (N de CA-11) | `GET /api/v1/games?page=1&limit=100` | US-010 |
| Suppression | `DELETE /api/v1/quizzes/:id` | US-008 (CA-36 à CA-42 ; tranche hub 3) |

### Fichiers produits

| Fichier | Rôle |
|---|---|
| `src/app/core/quizzes/quiz.service.ts` | Service HTTP et ses types (existe : `list()` et `getById()`) |
| `src/app/features/quizzes/quiz-list.ts` (`.html`, `.scss`) | Composant liste des quiz (nom indicatif, convention de `features/`) |
| `src/app/core/quizzes/quiz.service.spec.ts` | Tests du service |
| `src/app/features/quizzes/quiz-list.spec.ts` | Tests du composant |

Chemins corrigés le 2026-12-05 (#206 point 13) : l'ancienne version citait `src/app/content/quizzes/*` et `core/models/quiz.models.ts`, qui n'existent pas. `quiz.service` et son spec sont déplacés vers `core/quizzes/` par `refactor(core): move the hub client services into core` (#291).

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Liste paginée des quiz sous forme de cards | Formulaire de création / édition (US-ANG-011) |
| Nombre de questions (`question_summary.total`) | Glisser-déposer de composition (écarté, Q5) |
| Suppression avec garde `QUIZ_IN_USE` et parties terminées en cascade (Q6) | Résumé par niveau et type (CA-3), filtre par nom (CA-5, CA-6) : repoussés puis livrés |
| Route `/content/quizzes` et lien « Quiz » de la sidebar | Suppression en lot, tri des colonnes (YAGNI) |
| `QuizService` : liste paginée (US-ANG-011 ajoute création et modification) | |
| Tests unitaires (couverture ≥ 70 %) | |

---

## 🔍 Points de vigilance

### `question_summary.by_level` — cinq niveaux toujours présents

Corrigé le 2026-12-05 (#206 point 14) : l'ancienne vigilance disait que les clés absentes signalaient un niveau sans question ; le hub rend toujours les cinq niveaux (`question-summary.ts:7-8` du hub), un niveau vide porte `{ MCQ: 0, SPEED: 0 }`. CA-3 (livré) saute donc les niveaux dont les deux compteurs sont à 0 ; la réponse du hub n'est pas validée par `QuizService.getAll` (comme `total`) : un `by_level` absent ferait échouer le rendu de la liste (dette).

### Garde de suppression côté serveur

La suppression retourne `403 QUIZ_IN_USE` si le quiz est référencé par une partie active (`PENDING` ou `OPEN`). Angular intercepte ce code spécifique pour afficher un message explicite. Les parties en état `COMPLETED` ou `IN_ERROR` ne bloquent pas la suppression : elles sont supprimées en cascade avec le quiz (Q6, US-008 CA-39), d'où le nombre N du dialogue (CA-11).

### Route `/content/quizzes` ajoutée dans `app.routes.ts`

La route est ajoutée comme enfant de `content` avec le même guard `noActiveGameGuard`. Corrigé le 2026-12-05 (#206 point 16) : le lien « Quiz » n'existe pas dans la sidebar (`contentLinks`, `sidebar.ts:23-26`) ni la route dans `app.routes.ts:38` ; la tranche 5 ajoute les deux.

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [US-ANG-001 — Initialisation](US-ANG-001-init-session.md) | `AuthService`, `WebSocketService` |
| [US-ANG-003 — Gestion des questions](US-ANG-003-gestion-questions.md) | `QuestionService`, `QuestionListComponent` |
| [US-ANG-011 — Composer un quiz](US-ANG-011-composer-quiz.md) | Formulaire de création et d'édition (`create`, `update`, `getById` avec nom) |
| [Jalon « Préparer ses quiz »](JALON-preparer-quiz.md) | Tranches 5 à 8 et réécritures du 2026-12-05 |
| [US-008 — CRUD quiz (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-008-quiz-crud.md) | Endpoints et contrat API |

---

**Dernière mise à jour** : 2026-12-06 (`feat(quizzes): delete a quiz`)
**Statut** : Partiellement implémentée (2026-12-06, `feat(quizzes): list the quizzes`, #212) : **livrés** CA-1, 2, 4, 7 et 13 à 18 (tranche 5) : `QuizService.getAll`, `QuizList` (`features/quizzes/quiz-list.*`), route `/content/quizzes`, lien « Quiz » de la sidebar ; rendu non vérifié, smoke d'Olivier attendu. Puis CA-9 (« Nouveau quiz ») livré par la tranche 6 (`feat(quizzes): compose a new quiz`, #214). Puis CA-8 (crayon, route `/content/quizzes/:id`) livré par la tranche 7 (`feat(quizzes): edit a quiz`, #215), non vu dans un navigateur. Puis CA-10 à 12 (corbeille, dialogue avec N parties, `DELETE`, `403 QUIZ_IN_USE`) livrés par la tranche 8 (`feat(quizzes): delete a quiz`, décision #216) : rendu non vu au navigateur, `DELETE` et `QUIZ_IN_USE` non observés sur le vrai hub, smoke d'Olivier attendu. CA-3 livré par `feat(quizzes): show the questions of each quiz by level` (#328), rendu vérifié dans Chromium 1440 × 900 contre un hub simulé, non contre le hub réel. Voir [JALON-preparer-quiz.md](JALON-preparer-quiz.md).
**Sprint** : 3
