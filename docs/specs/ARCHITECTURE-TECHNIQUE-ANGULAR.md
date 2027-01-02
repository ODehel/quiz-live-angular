# ARCHITECTURE-TECHNIQUE-ANGULAR.md

## 📋 Stack et dépendances

| Élément | Choix | Justification |
|---|---|---|
| Angular | 21 LTS | Standalone par défaut, Signal inputs/outputs, pas de NgModules |
| State management | Angular Signals | État discret par événements, rendu fin, pas de flux continu |
| WebSocket | RxJS `webSocket` + `retryWhen` | Reconnexion, backoff exponentiel — RxJS excelle ici |
| HTTP | `HttpClient` + `provideAppInitializer` | Auto-login au boot, intercepteur Bearer global |
| Routing | Angular Router, lazy loading par zone | Un bundle par zone fonctionnelle |
| Drag-and-drop (compositeur quiz) | `@angular/cdk/drag-drop` | CDK officiel, pas de dépendance tierce |
| Tests | Jest + Angular Testing Library | Cohérence avec le serveur Node.js |

---

## 🗂️ Structure complète du projet

```
src/
├── app/
│   │
│   ├── core/                          ← Singletons injectés en root
│   │   ├── models/                    ← Interfaces TypeScript
│   │   │   ├── api.models.ts          ← Réponses REST
│   │   │   ├── game.models.ts         ← Modèles métier partie
│   │   │   ├── question.models.ts     ← Modèles métier question
│   │   │   ├── quiz.models.ts         ← Modèles métier quiz
│   │   │   └── websocket.models.ts    ← Messages WebSocket
│   │   ├── services/
│   │   │   ├── auth.service.ts        ← Auto-login, token JWT, refresh
│   │   │   ├── websocket.service.ts   ← Connexion WS, reconnexion RxJS
│   │   │   ├── game-state.service.ts  ← Signals : état courant de la partie
│   │   │   ├── health.service.ts      ← Version serveur
│   │   │   └── toast.service.ts       ← Notifications toast partagées
│   │   ├── themes/
│   │   │   └── theme.service.ts       ← Client HTTP des thèmes (et ses types)
│   │   ├── questions/
│   │   │   └── question.service.ts    ← Client HTTP des questions
│   │   ├── quizzes/
│   │   │   └── quiz.service.ts        ← Client HTTP des quiz (et PagedResponse)
│   │   ├── sounds/
│   │   │   └── sound.service.ts       ← Client HTTP des jingles
│   │   ├── games/
│   │   │   └── game.service.ts        ← Client HTTP des parties
│   │   ├── interceptors/
│   │   │   └── auth.interceptor.ts    ← Injection Bearer sur toutes les requêtes
│   │   ├── guards/
│   │   │   ├── auth.guard.ts          ← App initialisée ?
│   │   │   ├── active-game.guard.ts   ← Partie active requise (pilotage)
│   │   │   └── no-active-game.guard.ts ← Pas de partie active (contenu)
│   │   └── core.providers.ts          ← APP_INITIALIZER, provideHttpClient, etc.
│   │
│   ├── shared/                        ← Composants réutilisables
│   │   ├── confirm-dialog/
│   │   │   └── confirm-dialog.component.ts
│   │   ├── paginator/
│   │   │   └── paginator.component.ts
│   │   ├── status-badge/
│   │   │   └── status-badge.component.ts
│   │   └── timer/
│   │       └── timer.component.ts
│   │
│   ├── dashboard/
│   │   └── dashboard.component.ts
│   │
│   ├── content/
│   │   ├── content-shell.component.ts
│   │   ├── themes/
│   │   │   └── theme-list.component.ts
│   │   ├── questions/
│   │   │   ├── question-list.component.ts
│   │   │   └── question-form.component.ts
│   │   ├── quizzes/
│   │   │   ├── quiz-list.component.ts
│   │   │   └── quiz-form.component.ts
│   │   └── sounds/
│   │       └── sound-list.component.ts
│   │
│   ├── games/
│   │   ├── game-list.component.ts
│   │   ├── game-create.component.ts
│   │   └── game-results.component.ts
│   │
│   ├── pilot/
│   │   ├── pilot-shell.component.ts
│   │   ├── lobby/
│   │   │   └── lobby.component.ts
│   │   ├── play/
│   │   │   ├── play.component.ts
│   │   │   ├── mcq-control/
│   │   │   │   └── mcq-control.component.ts
│   │   │   ├── speed-control/
│   │   │   │   └── speed-control.component.ts
│   │   │   ├── player-list/
│   │   │   │   └── player-list.component.ts
│   │   │   ├── ranking/
│   │   │   │   └── ranking.component.ts
│   │   │   └── sound-panel/
│   │   │       └── sound-panel.component.ts
│   │   └── results/                   ← Alias vers game-results
│   │
│   ├── error/
│   │   └── error.component.ts
│   │
│   ├── app.routes.ts
│   ├── app.config.ts
│   └── app.component.ts
│
└── environments/
    ├── environment.ts
    └── environment.prod.ts
```

---

## 🏷️ Modèles TypeScript — `websocket.models.ts`

```typescript
export type GameStatus =
  | 'PENDING' | 'OPEN'
  | 'QUESTION_TITLE' | 'QUESTION_OPEN'
  | 'QUESTION_BUZZED' | 'QUESTION_CLOSED'
  | 'COMPLETED' | 'IN_ERROR';

export type QuestionType = 'MCQ' | 'SPEED';

// ── Messages Angular → Serveur ──────────────────────────────────────────────
export type OutboundMessage =
  | { type: 'auth';                    token: string }
  | { type: 'trigger_title' }
  | { type: 'trigger_choices' }
  | { type: 'trigger_correction' }
  | { type: 'trigger_next_question' }
  | { type: 'validate_answer' }
  | { type: 'invalidate_answer' }
  | { type: 'trigger_intermediate_ranking' }
  | { type: 'trigger_system_sound';    sound_id: SystemSoundId; targets?: string[] }
  | { type: 'play_sound';              sound_id: string;        targets?: string[] }
  | { type: 'auth_refresh';            token: string }
  | { type: 'request_game_state' };

export type SystemSoundId =
  | 'BUZZ_PRESSED' | 'BUZZ_LOCKED' | 'BUZZ_INVALIDATED'
  | 'CORRECT_ANSWER' | 'WRONG_ANSWER' | 'TIMER_END'
  | 'GAME_START' | 'GAME_END' | 'WAITING' | 'SUSPENSE';

// ── Messages Serveur → Angular (partielle : seuls les messages de synchronisation de l'état initial) ──
export type InboundMessage =
  | { type: 'auth_success';          username: string; role: string; expires_in: number }
  | { type: 'buzzer_connected';      username: string }
  | { type: 'buzzer_disconnected';   username: string }
  | { type: 'game_state_sync';       connected_buzzers: string[];   // usernames (US-ANG-001 CA-30)
                                     game_id?: string; status?: GameStatus;
                                     question_index?: number; quiz_id?: string;
                                     participants?: ParticipantState[];
                                     started_at?: string; time_limit?: number };
  // Sync complet (US-019 CA-14, US-ANG-001 CA-20) : game_id, status, question_index, quiz_id,
  // participants et connected_buzzers ; started_at et time_limit seulement pour QUESTION_OPEN
  // et QUESTION_BUZZED (US-019 CA-11 à CA-13).
  // Sync complet incomplet ou mal typé (champ requis absent, type faux, status hors GameStatus) : rejeté en entier (décision #42).
  // Aucun champ de partie : sync partiel, réponse à request_game_state sans partie active (CA-31)

// ── Types partagés ────────────────────────────────────────────────────────────
export interface ParticipantState {
  order: number;
  name: string;
  cumulative_score: number;
}

export interface RankingEntry {
  rank: number;
  participant_name: string;
  participant_order: number;
  cumulative_score: number;
  total_time_ms: number;
}
```

---

## 🎮 `GameStateService` — structure des Signals

```typescript
interface GameState {
  gameId:           string | null;
  status:           GameStatus | null;
  quizId:           string | null;
  questionIndex:    number | null;
  questionType:     QuestionType | null;
  questionTitle:    string | null;
  choices:          [string, string, string, string] | null;
  participants:     ParticipantState[];
  connectedBuzzers: string[];
  startedAt:        string | null;
  timeLimit:        number | null;
  remainingSeconds: number | null;
  playerAnswers:    PlayerAnswer[];
  allAnswered:      boolean;
  timerEnded:       boolean;
  currentBuzzer:    BuzzerState | null;
  lastSummaryMcq:   QuestionResultSummaryMcq | null;
  lastSummarySpeed: QuestionResultSummarySpeed | null;
  ranking:          RankingEntry[] | null;
}

// Signals exposés (lecture seule)
readonly state            = this._state.asReadonly();
readonly status           = computed(() => this._state().status);
// isActive : vrai pour OPEN et les quatre QUESTION_* ; faux pour PENDING, COMPLETED, IN_ERROR et null (décision #86)
readonly isActive         = computed(() => {
  switch (this.status()) {
    case 'OPEN':
    case 'QUESTION_TITLE':
    case 'QUESTION_OPEN':
    case 'QUESTION_BUZZED':
    case 'QUESTION_CLOSED':
      return true;
    default: // PENDING, COMPLETED, IN_ERROR, null
      return false;
  }
});
// isPiloting : vrai pour PENDING, OPEN et QUESTION_* ; faux pour null, COMPLETED et IN_ERROR (décisions #86 à #88)
readonly isPiloting       = computed(() => this.isActive() || this.status() === 'PENDING');
readonly canCorrect       = computed(() => {
  const s = this._state();
  return s.status === 'QUESTION_OPEN' && (s.allAnswered || s.timerEnded);
});
readonly connectedBuzzers = computed(() => this._state().connectedBuzzers);

// Liste initiale des buzzers : envoyé à chaque auth_success (US-ANG-001 CA-27, CA-32)
requestSync(): void { this.ws.send({ type: 'request_game_state' }); }
```

> **Buzzers connectés** : aucun polling (décision #34). Après chaque `auth_success`, `requestSync()` demande
> la liste initiale ; le hub répond par un `game_state_sync` dont `connected_buzzers` remplace la liste en bloc.
> Ensuite `buzzer_connected` ajoute le username s'il est absent (une seule occurrence, ordre inchangé s'il est déjà là) et `buzzer_disconnected` le retire (sans effet s'il est absent ; le hub les envoie à l'admin,
> US-009 CA-27 et CA-28). Un `game_state_sync` partiel (aucun champ de partie) ne met à jour que la liste des buzzers, un sync complet dégradé, ou qui porte des champs de partie sans `game_id` ni `status`, est rejeté en entier (décisions #42 et #43) ;
> la liste est conservée pendant une coupure de la socket (US-ANG-001 CA-27 à CA-33).

---

## 🔀 Routing complet — `app.routes.ts`

```typescript
export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    // Shell (topbar et sidebar) : route parente sans chemin. Elle porte authGuard pour toutes les pages
    // protégées, qui en sont les enfants : ni dashboard, ni content, ni games, ni pilot ne le répètent
    // (décisions #81, #104, #105 et #113). Implémenté pour dashboard et content/themes ; le reste est à venir.
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./dashboard/dashboard.component')
      },
      {
        path: 'content',
        // Implémenté le 2026-11-26 (décisions #117, #118 et #123) : noActiveGameGuard évalué par canActivateChild,
        // donc à chaque navigation vers un enfant de content, y compris d'une page de contenu à une autre pendant
        // une partie (US-ANG-002 CA-22). Posé avec le deuxième enfant de content (questions, US-ANG-003).
        canActivateChild: [noActiveGameGuard],
        // Pas de content-shell.component aujourd'hui : route sans composant (décision #105).
        loadComponent: () => import('./content/content-shell.component'),
        children: [
          { path: '',              redirectTo: 'questions', pathMatch: 'full' },
          { path: 'themes',        loadComponent: () => import('./content/themes/theme-list.component') },
          { path: 'questions',     loadComponent: () => import('./content/questions/question-list.component') },
          { path: 'questions/new', loadComponent: () => import('./content/questions/question-form.component') },
          { path: 'questions/:id', loadComponent: () => import('./content/questions/question-form.component') },
          { path: 'quizzes',       loadComponent: () => import('./content/quizzes/quiz-list.component') },
          { path: 'quizzes/new',   loadComponent: () => import('./content/quizzes/quiz-form.component') },
          { path: 'quizzes/:id',   loadComponent: () => import('./content/quizzes/quiz-form.component') },
          { path: 'sounds',        loadComponent: () => import('./content/sounds/sound-list.component') },
        ]
      },
      {
        path: 'games',
        children: [
          { path: '',           loadComponent: () => import('./games/game-list.component') },
          { path: ':id/results', loadComponent: () => import('./games/game-results.component') },
        ]
      },
      {
        path: 'pilot',
        loadComponent: () => import('./pilot/pilot-shell.component'),
        children: [
          { path: '',        redirectTo: 'lobby', pathMatch: 'full' },
          // activeGameGuard sur lobby et play seulement : en COMPLETED, isPiloting() est faux et
          // la navigation automatique vers /pilot/results ne doit pas être interceptée (décision #88)
          { path: 'lobby',   canActivate: [activeGameGuard], loadComponent: () => import('./pilot/lobby/lobby.component') },
          { path: 'play',    canActivate: [activeGameGuard], loadComponent: () => import('./pilot/play/play.component') },
          { path: 'results', loadComponent: () => import('./games/game-results.component') },
        ]
      },
    ]
  },
  { path: 'error', loadComponent: () => import('./error/error.component') },
  { path: '**',    redirectTo: 'dashboard' }
];
```

---

## 🛡️ Guards

```typescript
// auth.guard.ts — App initialisée (auto-login réussi)
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isReady()
    ? true
    : inject(Router).createUrlTree(['/error']);
};

// active-game.guard.ts — Partie active requise (posé sur pilot/lobby et pilot/play seulement, décision #88)
export const activeGameGuard: CanActivateFn = () => {
  const gs = inject(GameStateService);
  const router = inject(Router);
  // onceGameIsKnown (first-sync.ts) : décide tout de suite si une partie est en mémoire, sinon après le premier
  // game_state_sync du hub, 10 s au plus (rechargement, décisions #346 et #356). Règle des trois guards de partie.
  return onceGameIsKnown(gs, () => gs.isPiloting() || router.parseUrl('/dashboard'));
};

// no-active-game.guard.ts (core/game-state/) — Pas de partie active (backoffice)
// Destination : /pilot/lobby si status() vaut PENDING, sinon /pilot/play (décision #89).
// Rend un UrlTree et non `navigate()` puis `false` : le Router remplace la navigation courante (décision #112).
// Passe (true) si isPiloting() est faux (null, COMPLETED, IN_ERROR), et en état « Déconnecté » quelle que soit
// la valeur de isPiloting() : aucune partie n'est connue (US-ANG-002 CA-29). L'état « Déconnecté » est testé
// avant toute lecture du statut.
export const noActiveGameGuard: CanActivateFn = () => {
  const gs = inject(GameStateService);
  const gameInProgress = inject(GameInProgress);
  const router = inject(Router);
  if (inject(WebSocketService).isDisconnected()) return true;
  return onceGameIsKnown(gs, () => !gameInProgress.isActive() || router.parseUrl(activeGameRoute(gs.status())));
};
```

> **Où `noActiveGameGuard` est posé (décisions #113, #115, #117, #118 et #123).** `canActivateChild` sur le parent
> `content` (implémenté le 2026-11-26 avec le deuxième enfant, `questions`) : le guard vaut aussi d'une page de
> contenu à une autre pendant une partie (US-ANG-002 CA-22, décision #117) ; le modèle est un choix d'implémentation
> non observable (décisions #118 et #123). Le guard ne s'évalue qu'à la navigation : une page de contenu déjà ouverte
> quand une partie démarre reste inchangée, sans redirection (décision #115).

> **Quels statuts comptent comme pilotage (décisions #86 à #89).** `isPiloting()` est vrai pour `PENDING`, `OPEN`
> et les quatre `QUESTION_*` ; il est faux pour `null` (aucune partie connue), `COMPLETED` et `IN_ERROR`.
> `isActive()` est vrai pour `OPEN` et les quatre `QUESTION_*` seulement. Alignement sur le hub : une partie active
> est `PENDING` ou `OPEN` (US-010 CA-7 du hub), et le filtre d'`US-ANG-001` CA-17 exclut `COMPLETED` et `IN_ERROR`.
> Deux conséquences, acceptées. (1) `IN_ERROR` : les guards ne sont évalués qu'à la navigation et le banner
> `IN_ERROR` (US-ANG-008 CA-7, US-ANG-010 CA-24 à CA-26) ne navigue pas : il reste affiché sur `/pilot/play` ; en
> revanche une navigation fraîche vers `/pilot/lobby` ou `/pilot/play` en `IN_ERROR` est renvoyée vers `/dashboard`
> par `activeGameGuard` (US-ANG-010 CA-27). (2) `COMPLETED` : `activeGameGuard` n'est posé que sur `lobby` et `play`,
> `pilot/results` n'a que `authGuard`, pour que la navigation automatique vers `/pilot/results` (US-ANG-008 CA-6 et
> CA-22, US-ANG-010 CA-18) ne soit pas interceptée.

---

## ⚙️ Configuration — `app.config.ts`

```typescript
export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideAnimationsAsync(),
    provideAppInitializer(async () => {
      const auth = inject(AuthService);
      const ws = inject(WebSocketService);
      const gs = inject(GameStateService);
      const games = inject(GameService);
      await auth.initialize();   // POST /api/v1/token
      if (auth.isReady()) {
        ws.connect();              // Connexion WebSocket + auth
        await resumePendingGame(games, gs); // GET /api/v1/games?page=1&limit=1, partie `PENDING` seule (US-ANG-001 CA-17 à CA-19)
      }
    }),
  ]
};
```

---

## 🔄 Flux d'initialisation complet

```
provideAppInitializer
  ├── AuthService.initialize()
  │     └── POST /api/v1/token → token stocké dans signal
  │           → Échec : navigate('/error') — bloquant
  ├── WebSocketService.connect()
        └── new WebSocket(wsUrl)
              → send { type: 'auth', token }
              → reçoit auth_success (à chaque fois, y compris après auth_refresh)
              │     → GameStateService.requestSync() : send { type: 'request_game_state' }
              → reçoit game_state_sync (réponse à request_game_state, ou sync immédiat
              │   du hub si partie active, US-019 CA-11)
              │     → GameStateService.dispatch() : sync complet (game_id et status) = partie
              │       et liste ensemble, rejet entier s'il est incomplet ou mal typé (#42) ;
              │       sync partiel (aucun champ de partie) = liste seulement
              → reçoit buzzer_connected / buzzer_disconnected
                    → GameStateService ajoute / retire le username

  └── resumePendingGame() : GET /api/v1/games?page=1&limit=1, 10 s au plus
        → partie `PENDING` : GameStateService.initFromGame() (US-ANG-001 CA-17 à CA-19)
```

---

## 🎮 Contrat `PlayComponent` ↔ sous-composants

`PlayComponent` orchestre l'affichage conditionnel selon `GameStateService.status()` :

```typescript
// play.component.ts (squelette)
@Component({ template: `
  @if (gs.status() === 'QUESTION_TITLE' || gs.status() === 'QUESTION_OPEN'
       || gs.status() === 'QUESTION_CLOSED') {
    @if (gs.state().questionType === 'MCQ') {
      <app-mcq-control />
    } @else {
      <app-speed-control />
    }
  }
  @if (gs.state().ranking) {
    <app-ranking />           <!-- overlay, par-dessus tout -->
  }
  <app-player-list />         <!-- colonne gauche, toujours visible -->
  <app-sound-panel />         <!-- colonne droite, toujours visible -->
`})
export class PlayComponent {
  readonly gs = inject(GameStateService);
  readonly ws = inject(WebSocketService);
}
```

Les sous-composants **ne lisent que des signals computed** et **n'injectent pas `WebSocketService` directement**. Ils émettent des actions via `output()` (signal-based) que `PlayComponent` traite. Le seul endroit qui appelle `ws.send()` dans l'espace pilotage est `PlayComponent`.

---

**Dernière mise à jour** : 2026-11-26
