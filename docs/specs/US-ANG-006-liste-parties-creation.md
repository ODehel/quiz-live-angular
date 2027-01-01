# US-ANG-006 — Liste des parties et création

> **Jalon « Parties »** : le sort de CA-1 à CA-12 et CA-26 (nécessaires, réécrits ou repoussés) est dans [`JALON-parties.md`](JALON-parties.md). Aucun CA de cette US n'est retiré ni renuméroté ; les réécritures sont des décisions (#182 à #190).

> **Jalon « première partie réelle »** : les CA nécessaires, repoussés ou réécrits pour une première partie réelle sont dans [`JALON-premiere-partie-reelle.md`](JALON-premiere-partie-reelle.md). Aucun CA de cette US n'est modifié, retiré ni renuméroté.

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** consulter l'historique de mes parties, créer une nouvelle partie en choisissant un quiz et des participants, et y accéder directement,
> **afin de** gérer le cycle de vie complet de mes sessions de jeu.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `GameService` ≥ 80 %. Couverture `GameListComponent` et `GameCreateComponent` ≥ 70 %.

---

### Liste des parties — `GameListComponent`

#### Chargement initial

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | Au chargement, `GET /api/v1/games?page=1&limit=20` est appelé | Liste triée par date de création décroissante |
| CA-2 | Chaque ligne affiche : nom du quiz associé, statut (via `StatusBadgeComponent`), date de création formatée, nombre de participants | Le nom du quiz est résolu localement depuis un index `quiz_id → quiz_name` |
| CA-3 | `PaginatorComponent` affiche la navigation entre les pages | Conforme à `{ page, total_pages }` de la réponse serveur |

> **Note sur CA-2** : `GET /api/v1/games` retourne `quiz_id` mais pas `quiz_name`. Angular charge les noms des quiz en parallèle via `GET /api/v1/quizzes?limit=100` au chargement, puis fait correspondre `quiz_id → quiz_name` localement via une `Map`.

#### Navigation contextuelle

| # | Critère | Résultat attendu |
|---|---|---|
| CA-4 | Un clic sur "Voir" d'une partie `COMPLETED` ou `IN_ERROR` navigue vers `/games/:id/results` | Accès aux résultats finaux, relus du hub (`GET /api/v1/games/:id/results`, US-ANG-008 CA-43), sans rien hydrater. **Réécrit par la décision #322 (2026-12-22)** : une partie `IN_ERROR` n'avait pas de « Voir », le hub refusait ses résultats (`409 GAME_NOT_COMPLETED`). **Rouvert le 2026-12-30** : le hub sert les résultats partiels d'une partie `IN_ERROR` (US-013 CA-17 à CA-20, décision #297 du hub, `status: "IN_ERROR"`), donc « Voir » est offert aussi sur `IN_ERROR` et mène au même écran, titré « Résultats partiels » avec la note « Partie interrompue par une erreur serveur : seules les questions jouées sont comptées. » (US-ANG-008 CA-43). Même règle sur le dashboard (US-ANG-002 CA-14), écrite une fois dans `core/games/game-view.ts` |
| CA-5 | Un clic sur "Voir" d'une partie `PENDING` navigue vers `/pilot/lobby` | Reprise du lobby. **Jalon Parties (#196)** : la partie est lue (`GET /games/:id`) et `GameStateService` est hydraté avant la navigation ; lecture en échec ou statut lu différent de `PENDING` : toast « La partie n'a pas pu être ouverte », rien d'hydraté, on reste sur `/games` |
| CA-6 | Un clic sur "Voir" d'une partie `OPEN` ou `QUESTION_*` navigue vers `/pilot/play` | Reprise du pilotage en cours. **Réécrit par la décision #306 (2026-12-17)** : « Voir » n'apparaît que sur une partie `OPEN` (entre deux questions, ou avant la première) ; une partie `QUESTION_*` n'a que « Supprimer » (#184). Au clic : si cette partie (même `game_id`) est déjà démarrée en mémoire, navigation directe vers `/pilot/play`, sans rien demander ni écraser ; sinon `request_game_state` est envoyé et le premier `game_state_sync` reçu après l'envoi décide, attendu 10 s au plus (**réécrit par le choix d'Olivier du 2026-12-17, décision #307**). S'il porte ce `game_id` et le statut `OPEN`, l'état est hydraté (participants avec `buzzer_username` et `cumulative_score`, `quiz_id`, `question_index`, buzzers connectés) puis `/pilot/play` s'ouvre. Sinon : sans partie (réponse du hub quand aucune partie n'est active), autre `game_id` ou statut ≠ `OPEN` : échec immédiat ; aucun sync sous 10 s : échec. L'échec affiche le toast « La partie n'a pas pu être ouverte », rien d'hydraté, on reste sur `/games` (même règle d'échec que CA-5). Les autres `game_state_sync` d'une partie active non `PENDING` restent ignorés (#191) **tant qu'une partie est en mémoire** ; **réécrit par la décision #346 (2026-12-31)** : un rechargement reprend la partie démarrée de lui-même (`OPEN` et `QUESTION_*`, US-ANG-001 CA-36), « Voir » reste le geste d'une ligne `OPEN` quand rien n'est en mémoire |

#### Suppression

| # | Critère | Résultat attendu |
|---|---|---|
| CA-7 | Le bouton "Supprimer" est visible uniquement sur les parties en statut `PENDING` | Les parties `OPEN`, `COMPLETED` ou `IN_ERROR` n'ont pas de bouton de suppression. **Réécrit par la décision #184 puis par la décision #330 (2026-12-24)** : « Supprimer » est visible sur toute partie en cours (`PENDING`, `OPEN`, `QUESTION_*`) et sur une partie `IN_ERROR` (le hub accepte `DELETE` sur ce statut, US-010 CA-47) ; jamais sur `COMPLETED`. Une partie `IN_ERROR` n'a que « Supprimer » (pas de « Voir », CA-4). Le dialogue (CA-8) y est écrit pour l'erreur : titre « Supprimer la partie en erreur ? », bouton d'annulation « Conserver la partie » |
| CA-8 | Un clic sur "Supprimer" ouvre `ConfirmDialogComponent` avec le nom du quiz associé | La confirmation est requise avant tout appel réseau |
| CA-9 | Après confirmation, `DELETE /api/v1/games/:id` est appelé | En cas de `204` : la liste est rechargée avec toast "Partie supprimée" |

#### Bouton "Nouvelle partie"

| # | Critère | Résultat attendu |
|---|---|---|
| CA-10 | Le bouton "Nouvelle partie" est affiché en en-tête | Toujours visible |
| CA-11 | Si `GameStateService.isPiloting()` est `true`, un clic affiche un toast "Une partie est déjà en cours" et ne navigue pas | Pas de navigation |
| CA-12 | Sinon, un clic navigue vers `/games/new` | Navigation Angular Router |

---

### Formulaire de création — `GameCreateComponent`

#### Chargement initial

| # | Critère | Résultat attendu |
|---|---|---|
| CA-13 | Au chargement de `/games/new`, `GET /api/v1/quizzes?limit=100` est appelé pour peupler le select de quiz | Liste triée par date décroissante — pas de pagination dans ce contexte. Échec : voir CA-31 |
| CA-14 | Si `GameStateService.isPiloting()` est `true` au chargement, redirection vers `/pilot/play` avec toast d'avertissement | Sécurité défensive — le guard devrait déjà empêcher l'accès |

#### Sélection du quiz

| # | Critère | Résultat attendu |
|---|---|---|
| CA-15 | Le select de quiz affiche le nom de chaque quiz | Option par défaut "— Sélectionner un quiz —" désactivée |
| CA-16 | À la sélection d'un quiz, `GET /api/v1/quizzes/:id` est appelé pour afficher l'aperçu | Aperçu : nombre de questions, répartition MCQ/SPEED, niveaux min–max |
| CA-17 | Si aucun quiz n'est disponible (liste vide), un message "Aucun quiz disponible — créez d'abord un quiz" est affiché avec un lien vers `/content/quizzes/new` | Pas d'option vide dans le select. **Précisé le 2026-12-06** ([US-ANG-011](US-ANG-011-composer-quiz.md), CA-26) : la route existe avec la tranche 6 du jalon « Préparer ses quiz » (livrée, #214). **Constat du 2026-12-06 (#214)** : `GameCreate` n'affichait pas ce lien. **Livré le 2026-12-06** (`feat(quizzes): edit a quiz`, #215) : « Aucun quiz disponible — créez d'abord un quiz », « créez d'abord un quiz » étant un lien vers `/content/quizzes/new` |

#### Saisie des participants

| # | Critère | Résultat attendu |
|---|---|---|
| CA-18 | Le formulaire démarre avec un participant vide, le bouton "+ Ajouter" est disponible jusqu'à 10 participants | Minimum 1 participant au moment de la soumission |
| CA-19 | Chaque champ de nom de participant est validé : non vide, ≤ 50 caractères | Message d'erreur inline sous le champ en erreur. **Précisé le 2026-12-11** (décision #246) : le champ en erreur est aussi marqué (`aria-invalid`, bordure rouge) quand son message s'affiche, et seulement alors, comme les formulaires de question et de quiz |
| CA-20 | Les noms de participants doivent être uniques au sein de la liste (comparaison locale insensible à la casse) | Message d'erreur inline "Ce nom est déjà utilisé" |
| CA-21 | Le bouton de suppression `×` retire un participant — désactivé si un seul participant est présent | Au minimum 1 participant requis |
| CA-22 | Le compteur `N / 10` s'affiche à côté du libellé "Participants" | Calculé depuis `participants().length` |

#### Soumission

| # | Critère | Résultat attendu |
|---|---|---|
| CA-23 | Le bouton "Créer la partie" est désactivé si aucun quiz n'est sélectionné ou si la liste de participants est invalide | Désactivation via `computed` — aucun appel réseau possible dans cet état |
| CA-24 | Un clic sur "Créer la partie" appelle `POST /api/v1/games` avec `{ quiz_id, participants: [nom1, nom2, ...] }` | Les participants sont envoyés sous forme de tableau de chaînes, dans l'ordre d'ajout |
| CA-25 | En cas de `201` : `GameStateService.initFromGame()` est appelé, navigation vers `/pilot/lobby` | La partie est immédiatement considérée comme active |
| CA-26 | En cas de `409 ACTIVE_GAME_EXISTS` : toast d'erreur "Une partie est déjà en cours" avec lien "Reprendre la partie" | Pas de navigation. **Implémenté (décision #200)**, tel que réécrit par #182 : le lien n'existe que si la dernière partie relue (`GET /games?page=1&limit=1`) est `PENDING` ; sans durée ; le clic hydrate l'état puis ouvre `/pilot/lobby`, sauf si une partie est déjà pilotée (rien n'est écrasé). Autre statut, lecture en échec ou absence de partie : toast sans lien, 4 s. Vu au smoke le 2026-12-05 sur `2da9d88` (voir le statut) |
| CA-27 | En cas de `404 QUIZ_NOT_FOUND` : toast d'erreur "Le quiz sélectionné n'existe plus" | Rechargement de la liste des quiz |
| CA-28 | En cas d'erreur réseau ou `5xx` : toast d'erreur générique | Pas de navigation |
| CA-29 | Un champ de nom de participant en erreur est relié à son message d'erreur inline (CA-19, CA-20) | Le champ porte `aria-describedby`, dont la valeur est l'identifiant du message affiché sous lui ; l'attribut est posé exactement quand le message s'affiche (même condition que `aria-invalid`) et absent sinon ; chaque participant a un message d'identifiant distinct. **Ajouté le 2026-12-12** |
| CA-30 | La liste « Quiz » de `/games/new` a l'habillage `.field-select` de la maquette `quiz-buzzer-question-form.html` | **Ajouté le 2026-12-13** (visuel inerte repris d'office à la porte 1 de `feat(ui): align the form controls with the mockup`, décision #271). Chevron SVG de la maquette (14 px, à 12 px du bord droit), `appearance: none`, `padding-right` 36 px, curseur main ; même définition globale que toutes les listes (`select.field-input`). `quiz-buzzer-game-setup.html` montre une carte de quiz et non une liste : la carte n'est pas reprise ici (hors périmètre de la session). Comportement inchangé (CA-13 et suivants). **Implémenté le 2026-12-13** (`feat(ui): align the form controls with the mockup`, décision #271) : `game-create.spec.ts` ; vu dans un navigateur (capture de la PR) |
| CA-31 | Si `GET /api/v1/quizzes?limit=100` échoue (au chargement, ou au rechargement après `404 QUIZ_NOT_FOUND`, CA-27), un message fixe « Impossible de charger les quiz. Rechargez la page pour réessayer. » s'affiche sous le select, dans le champ « Quiz » (`role="alert"`, `data-testid="quizzes-error"`) | « Aucun quiz disponible — créez d'abord un quiz » (CA-17) ne s'affiche jamais sur un échec : la liste est inconnue, pas vide. Ni bouton « Réessayer » ni toast (YAGNI). Un chargement réussi ensuite (rechargement après `QUIZ_NOT_FOUND`) efface le message ; si le rechargement échoue, le message s'affiche et l'ancienne liste reste inchangée. Le reste de l'écran ne change pas ; « Créer la partie » reste inactif tant qu'aucun quiz n'est sélectionné. Constat reporté d'office : le CDC est muet sur l'échec, hors partie jouée. **Ajouté le 2026-12-15** (choix d'Olivier). **Implémenté le 2026-12-15** (`fix(game-create): show an error when the quiz list fails to load`, décision #284) : `game-create.spec.ts`, prouvé en jsdom, non vu dans un navigateur (message sans maquette) |

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code.

### `GameService` — interface publique complète

```typescript
@Injectable({ providedIn: 'root' })
export class GameService {
  getAll(params?: { page?: number; limit?: number }): Observable<PagedResponse<Game>>;
  getById(id: string): Observable<Game>;
  getActive(): Observable<Game | null>;
  getRecent(limit: number): Observable<Game[]>;
  getCount(): Observable<number>;
  getResults(id: string): Observable<GameResults>;
  create(dto: CreateGameDto): Promise<Game>;
  start(id: string): Promise<Game>;
  delete(id: string): Promise<void>;
}
```

### `GameCreateComponent` — state local

```typescript
protected readonly quizzes           = signal<QuizSummary[]>([]);
protected readonly selectedQuizId    = signal<string | null>(null);
protected readonly quizPreview       = signal<QuizDetail | null>(null);
protected readonly isLoadingPreview  = signal(false);
protected readonly participants      = signal<string[]>(['']);
protected readonly fieldErrors       = signal<Record<string, string>>({});
protected readonly isSubmitting      = signal(false);
protected readonly isValid = computed(() =>
  this.selectedQuizId() !== null &&
  this.participants().length >= 1 &&
  this.participants().every(p => p.trim().length > 0 && p.trim().length <= 50) &&
  new Set(this.participants().map(p => p.trim().toLowerCase())).size === this.participants().length
);
```

### Mise à jour de `GameStateService` après création

```typescript
// Dans GameStateService
initFromGame(game: Game): void {
  this._state.update(() => ({
    ...INITIAL_STATE,
    gameId:       game.id,
    status:       'PENDING',
    quizId:       game.quiz_id,
    participants: game.participants.map(p => ({
      order:            p.order,
      name:             p.name,
      cumulative_score: 0
    }))
  }));
}
```

### Enrichissement des noms de quiz dans `GameListComponent`

```typescript
forkJoin({
  games:   this.gameService.getAll({ page: 1, limit: 20 }),
  quizzes: this.quizService.getAll({ limit: 100 })
})
.pipe(takeUntilDestroyed())
.subscribe(({ games, quizzes }) => {
  const quizNameMap = new Map(quizzes.data.map(q => [q.id, q.name]));
  this.games.set(games.data.map(g => ({
    ...g,
    quizName: quizNameMap.get(g.quiz_id) ?? g.quiz_id
  })));
  this.totalPages.set(games.total_pages);
});
```

### Endpoints consommés

| Appel | Endpoint | US serveur | Contexte |
|---|---|---|---|
| Liste des parties | `GET /api/v1/games` | US-010 | `GameListComponent` |
| Liste des quiz (enrichissement) | `GET /api/v1/quizzes?limit=100` | US-008 | `GameListComponent` |
| Liste des quiz (select création) | `GET /api/v1/quizzes?limit=100` | US-008 | `GameCreateComponent` |
| Quiz par ID (aperçu) | `GET /api/v1/quizzes/:id` | US-008 | `GameCreateComponent` |
| Création de partie | `POST /api/v1/games` | US-010 | `GameCreateComponent` |
| Suppression de partie | `DELETE /api/v1/games/:id` | US-010 | `GameListComponent` |

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Liste paginée des parties avec statuts | Filtrage de la liste par statut (YAGNI) |
| Navigation contextuelle selon le statut de la partie | Édition des participants après création (→ US-ANG-007 lobby) |
| Suppression des parties `PENDING` uniquement | Suppression des parties actives ou terminées |
| Aperçu du quiz sélectionné (nb questions, MCQ/SPEED, niveaux) | Validation des questions du quiz avant création (YAGNI) |
| Validation locale des participants (unicité, longueur) | |
| Mise à jour immédiate de `GameStateService` après création | Attente du `game_state_sync` WebSocket pour initialiser l'état |
| Tests unitaires et d'intégration (couverture ≥ 70 %) | Déploiement / CI-CD |

---

## 🔍 Points de vigilance

### Mise à jour de `GameStateService` — REST vs WebSocket

Après la création (`POST` → `201`), Angular met à jour `GameStateService` directement via `initFromGame()` sans attendre `game_state_sync`. Ce choix garantit une navigation immédiate vers le lobby. Si `game_state_sync` arrive ensuite, `dispatch()` le traite normalement — l'état est simplement confirmé.

### Enrichissement du nom de quiz — limite à 100

Si un utilisateur possède plus de 100 quiz (cas extrême), certains noms ne seront pas résolus et l'UUID sera affiché à la place. Ce compromis est acceptable (KISS).

### Unicité des participants — comparaison insensible à la casse

La validation locale utilise `.toLowerCase()` pour être cohérente avec la validation serveur. "Alice" et "alice" sont considérés comme des doublons.

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [US-ANG-001 — Initialisation](US-ANG-001-init-session.md) | `GameStateService` |
| [US-ANG-007 — Lobby](US-ANG-007-lobby.md) | Suite immédiate après création |
| [US-010 — CRUD des parties (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-010-game-crud.md) | Endpoints POST, GET, DELETE |
| [US-008 — CRUD des quiz (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-008-quiz-crud.md) | Endpoint GET pour l'aperçu et l'enrichissement |

---

**Dernière mise à jour** : 2026-12-06
**Statut** : Partiellement implémentée (le 2026-12-04, `feat(games): resume the pending game after a refused creation`, décision #200 : CA-26 implémenté et prouvé en jsdom : action seulement pour une partie `PENDING`, toast sans durée, « Créer » bloqué pendant la relecture, hydratation puis lobby au clic, rien d'écrasé si une partie est déjà pilotée, toast simple sinon ; **vu au smoke le 2026-12-05 sur `2da9d88`** (hub local sur la branche `session/feat-websocket-close-a-connection-that-stops-answering-pings`, `8e0334e`, pas `main` ; ce smoke ne touche pas à ces routes) : `409` après une partie `PENDING` et après une partie `OPEN`, toast avec bouton « Reprendre la partie » lisible et semblable à un lien pour `PENDING`, toujours là après 10 s, clic menant au lobby de la partie avec son participant, double clic rapide : lobby une seule fois, toast fermé ; pour `OPEN` : toast sans bouton, disparu seul après 8 s ; non vu : `COMPLETED`, lecture en échec, plus de partie active, garde « ne rien écraser », « Créer » bloqué pendant la relecture, délai de 10 s, `data[0]` avec plus d'une partie ; puis le 2026-12-03, `feat(games): list the games with their quiz, status and date`, décision #193 ; puis `feat(games): resume a pending game from the list`, décision #196 : CA-5, « Voir » d'une partie `PENDING` hydrate l'état et ouvre `/pilot/lobby`, non vu dans un navigateur ; puis, le 2026-12-04, `feat(games): delete an active game from the list`, décision #197 : CA-7 à CA-9, « Supprimer » sur toute partie active avec confirmation, liste rechargée et toast, non vus dans un navigateur) : CA-1 à CA-3 et CA-10 à CA-12, tels que réécrits par `JALON-parties.md` (`GameService.getAll`, `GameList` dans `features/games/game-list.ts`, route `/games` sans garde, lien « Toutes les parties », `StatusBadge` et `Paginator` minimaux dans `shared/ui`, `NewGameOpener` partagé avec le dashboard) ; non vue dans un navigateur. Non implémentés : `getActive`, `getRecent`, `getCount`, `getResults` ; le formulaire de création (`GameCreate`, CA-13 à CA-28) vient de sessions antérieures, son état n'est pas relevé ici. Repoussés par le jalon : CA-4 et CA-6. Puis, le 2026-12-06, `feat(quizzes): edit a quiz`, décision #215 : CA-17, lien « créez d'abord un quiz » vers `/content/quizzes/new` dans le message de liste vide, prouvé en jsdom, non vu dans un navigateur. Puis, le 2026-12-15, `fix(game-create): show an error when the quiz list fails to load`, décision #284 : CA-31, message d'échec du chargement de la liste des quiz sous le select, prouvé en jsdom, non vu dans un navigateur. État antérieur (vérifié dans `src/app` le 2026-11-24, `aef383d`) : ni `GameService`, `GameListComponent`, `StatusBadgeComponent` ni `PaginatorComponent`, aucune route des parties. Puis, le 2026-12-17, `feat(games): resume an open game from the list and the dashboard`, décision #307 : CA-6 tel que réécrit par #306 (« Voir » sur une partie `OPEN`, reprise par `request_game_state`, toast d'échec), prouvé en jsdom et contre le hub réel par `e2e/resume-game.spec.ts`.
**Sprint** : 4

Le 2026-12-22, `feat(games): show the results of a completed game`, décision #322 : CA-4 tel que réécrit, « Voir » sur une partie `COMPLETED` de la liste ouvre `/games/:id/results`, prouvé en jsdom, rendu non vu dans un navigateur.
