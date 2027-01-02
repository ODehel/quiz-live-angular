# US-ANG-010 — Robustesse et reconnexion

> **Jalon « Parties »** : le sort de CA-20 (nécessaires, réécrits ou repoussés) est dans [`JALON-parties.md`](JALON-parties.md). Aucun CA de cette US n'est retiré ni renuméroté ; les réécritures sont des décisions (#182 à #190).

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** que l'application se reconnecte automatiquement en cas de perte réseau, synchronise l'état de la partie et renouvelle son token sans intervention de ma part,
> **afin de** ne jamais perdre le contrôle d'une partie en cours à cause d'une instabilité réseau ou d'une expiration silencieuse.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `WebSocketService` (scénarios de reconnexion) ≥ 90 %. Couverture `AuthService` (refresh cycle complet) ≥ 90 %. Couverture `GameStateService` (dispatch `game_state_sync`) 100 %.

---

### Reconnexion automatique — `WebSocketService`

#### Backoff exponentiel

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | Toute perte de connexion WebSocket (coupure réseau, timeout serveur, code de fermeture non-terminal) déclenche une tentative de reconnexion | Première tentative après 1 s, puis 2 s, 4 s, 8 s… plafonné à 30 s |
| CA-2 | Le backoff est réinitialisé à 1 s dès qu'une reconnexion aboutit à un `auth_success` | Le compteur de tentatives est remis à 0 |
| CA-3 | Pendant la fenêtre de reconnexion, `WebSocketService.isReconnecting()` est `true` | L'indicateur de connexion dans la topbar passe à orange "Reconnexion…" (conforme à US-ANG-002 CA-24) |
| CA-4 | À la reconnexion réussie, `WebSocketService.isConnected()` repasse à `true` | L'indicateur de connexion dans la topbar repasse au vert "Connecté" |

#### Codes de fermeture terminaux — pas de retry

| # | Critère | Résultat attendu |
|---|---|---|
| CA-5 | Code `4004` (session replaced — second onglet) : pas de reconnexion, navigation vers `/error` avec le message de la décision #28 (« Votre session a été ouverte dans un autre onglet. Fermez celui-ci ou rechargez la page pour reprendre la main. »), sans `close()` ni demande de token : voir `US-ANG-001` CA-26 (décision #45) | Un seul onglet peut piloter une partie à la fois |
| CA-6 | Code `4001` (token invalide — cas non résolvable) : pas de reconnexion, navigation vers `/error` en variante `invalid-credentials` (« Identifiants invalides », `ErrorService.invalidCredentials()`, choix d'Olivier le 2026-12-16, décision #303), sans `close()` ni demande de token | Le token est structurellement invalide — un refresh ne résoudrait rien |

#### Codes de fermeture nécessitant un refresh avant retry

| # | Critère | Résultat attendu |
|---|---|---|
| CA-7 | Code `4002` (token expiré côté serveur) : `AuthService.refresh()` est appelé avant la reconnexion | Nouveau token obtenu via `POST /api/v1/token`, puis reconnexion avec `{ type: 'auth', token: <nouveau> }` |
| CA-8 | Si le refresh d'un `4002` échoue (réseau indisponible) : 3 essais au plus, 5 s entre deux essais, sans reconnexion pendant ce temps (décision #348) | Au 1er succès, reconnexion avec le nouveau token ; après 3 échecs, plus aucune reconnexion et navigation vers `/error` (variante `connection-lost`) |

---

### Refresh silencieux du token — `AuthService`

#### Refresh proactif sur `token_expiring_soon`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-9 | À la réception de `token_expiring_soon` via WebSocket, `AuthService.refresh()` est appelé en arrière-plan | `POST /api/v1/token` — aucune interruption visible, aucun toast |
| CA-10 | En cas de succès, `WebSocketService` envoie immédiatement `{ type: 'auth_refresh', token: '<nouveau>' }` sur la connexion WebSocket **existante** | La connexion n'est pas interrompue — conforme à l'US-021 serveur |
| CA-11 | À la réception de `auth_success` après `auth_refresh` : `AuthService` stocke le nouveau token, `WebSocketService.isReady` reste `true` | Le `expires_in` du nouveau token repart de son maximum |
| CA-12 | En cas d'échec de `AuthService.refresh()` : nouvelle tentative après 5 s, jusqu'à 3 fois | Après 3 échecs, la connexion WebSocket est fermée intentionnellement — le backoff exponentiel de reconnexion reprend |
| CA-12b | Une annonce `token_expiring_soon` reçue sur une connexion pendant qu'une boucle de relances (CA-9 à CA-12) tourne sur cette même connexion — requête en vol ou attente de 5 s — est ignorée : une seule boucle par connexion, donc un seul `refresh()` et un seul `auth_refresh` | La boucle terminée (succès avec envoi de `auth_refresh`, ou 3 échecs avec fermeture), une nouvelle annonce sur la même connexion relance un `refresh()` ; l'état est propre à chaque socket : une socket fermée n'annonce plus rien, et la connexion ouverte par la reconnexion repart à zéro sans rien hériter de la précédente. Constat reporté d'office : le CDC était muet, hors partie jouée |

#### Refresh réactif sur `token_expired`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-13 | À la réception de `token_expired` : traitement identique au code de fermeture `4002` — refresh puis reconnexion complète | `token_expired` est le signal que la connexion va être fermée côté serveur |

---

### Synchronisation de l'état après reconnexion — `GameStateService`

#### Réception de `game_state_sync`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-14 | À la réception d'un `game_state_sync` partiel (aucun champ de partie, réponse à `request_game_state`) alors que l'état local est `PENDING`, seuls les buzzers connectés sont remplacés (US-ANG-001 CA-31) | Les participants restent ceux de l'état en mémoire ; l'UI du lobby est cohérente — pas de navigation. Le hub n'envoie aucun sync `PENDING` (US-019 CA-15) |
| CA-15 | À la réception de `game_state_sync` avec `status: 'OPEN'`, le signal est mis à jour avec les participants et les scores cumulés | Si l'écran courant est `/pilot/lobby`, l'`effect()` déclenche la navigation vers `/pilot/play` |
| CA-16 | À la réception de `game_state_sync` avec `status: 'QUESTION_TITLE'` ou `'QUESTION_CLOSED'`, le signal est mis à jour sans `started_at` ni `time_limit` | L'écran MCQ affiche le titre ou le récapitulatif de correction sans chrono actif |
| CA-17 | À la réception de `game_state_sync` avec `status: 'QUESTION_OPEN'` ou `'QUESTION_BUZZED'` incluant `started_at` et `time_limit`, le chrono local est recalculé | `remaining = time_limit - (Date.now() - new Date(started_at).getTime()) / 1000` — puis le chrono reprend normalement |
| CA-18 | À la réception de `game_state_sync` avec `status: 'COMPLETED'`, navigation automatique vers `/pilot/results` | Via `effect()` dans `PlayComponent` |
| CA-19 | À la réception de `game_state_sync` avec `status: 'IN_ERROR'`, le banner d'erreur bloquant est affiché | Conforme à US-ANG-008 CA-7. Le hub n'envoie aucun sync `IN_ERROR` (US-019 CA-15) : cas défensif, le chemin réel est `INTERNAL_ERROR` (CA-24, décision #329) |
| CA-15b | À la reconnexion, un `game_state_sync` complet qui décrit la partie **que le maître pilote déjà** (même `game_id`, état local actif, statut du sync actif) remplace `status`, `question_index`, les participants (scores, buzzers ; le rang reste), le temps (`remaining_seconds`) et l'avancement de la question (US-ANG-008 CA-93, décision #350), et remet `nextQuestionRequested` à faux ; le type, le titre et les choix restent si le hub est à la même question, sinon ils sont relus du quiz. Un sync d'une autre partie, ou sur un lobby `PENDING`, est ignoré comme avant (#182, #191) | Un écran qui avait manqué un message rattrape le hub. Décisions #338 et #350 |
| CA-20 | Après une reconnexion, l'état de partie n'est pas réinitialisé quand aucun `game_state_sync` complet n'arrive : le hub n'en envoie ni pour `PENDING`, ni pour `IN_ERROR`, ni pour `COMPLETED` (US-019 CA-15), et la réponse partielle à `request_game_state` ne change que les buzzers (US-ANG-001 CA-31, CA-33) | **Rouvert par le jalon Parties, puis repoussé** (`GET /api/v1/games` est livré, mais CA-20 reste hors jalon, décision #187 : il rouvre avec le sync complet du hub, US-019 ; [`JALON-parties.md`](JALON-parties.md)). Détecter qu'une partie a disparu pendant la coupure relève de `GameStateService.syncInitial()` (US-ANG-001 CA-17 à CA-19). D'ici là, une partie terminée ou en erreur pendant la coupure reste affichée |

#### Recalcul du chrono après reconnexion

| # | Critère | Résultat attendu |
|---|---|---|
| CA-21 | La fonction de recalcul du temps restant est une **fonction pure testable indépendamment** du composant | `computeRemaining(startedAt: string, timeLimit: number): number` — exportée depuis un fichier utilitaire |
| CA-22 | Si `remaining < 0` au moment du recalcul (question expirée pendant la déconnexion), `remaining` est fixé à 0 | Pas de valeur négative affichée |
| CA-23 | Si `remaining > timeLimit` au moment du recalcul (horloge désynchronisée), `remaining` est plafonné à `timeLimit` | Valeur défensive — évite un chrono supérieur au temps initial |

---

### Gestion de l'état `IN_ERROR`

| # | Critère | Résultat attendu |
|---|---|---|
| CA-24 | Quand le hub envoie `error` avec le code `INTERNAL_ERROR` pendant le pilotage (une sauvegarde échouée trois fois, hub US-011 CA-36), `GameStateService` pose le statut `IN_ERROR` et un banner rouge bloquant est affiché par-dessus `PlayComponent` | Message : « La partie est en erreur serveur — le jeu a été interrompu ». **Précisé par la décision #329** : le hub n'envoie ce message qu'à l'admin, sans `game_state_sync` ni fermeture de socket ; il ne change le statut que d'une partie active (`OPEN` à `QUESTION_CLOSED`), jamais `PENDING` ni `COMPLETED` ; aucun toast de refus (le banner dit tout) ; le code reste donné à `hubErrors$` une fois le statut posé. **Verrouillé (suite de #329)** : `IN_ERROR` est terminal, un message de partie arrivé après l'erreur (`question_title`, `question_open`, `buzz_locked`, `buzz_unlocked`, `question_choices`, `player_answered`, `all_answered`, `timer_end`, `question_result_summary`, `game_completed`, `intermediate_ranking`, `question_media`) est ignoré et ne relève pas le statut ; `reset()` et `initFromGame` ouvrent la partie suivante normalement |
| CA-25 | Le banner `IN_ERROR` propose un seul bouton, « Retour au tableau de bord » | Navigation vers `/dashboard`. **Réécrit par la décision #329** : le bouton « Voir les résultats partiels » était impossible, `GET /api/v1/games/:id/results` répondait `409` hors `COMPLETED`. **Précisé le 2026-12-30** : le hub sert désormais les résultats partiels (US-013 CA-17), qu'on ouvre par « Voir » depuis la liste et le dashboard (US-ANG-006 CA-4) ; le banner garde son bouton unique, un bouton « Voir les résultats partiels » y reste en dette (`DEBTS.md`) |
| CA-26 | Aucune action de pilotage n'est possible depuis l'état `IN_ERROR` | Le banner couvre la page de pilotage, dont la scène et les zones sont inertes (attribut `inert` : ni clic ni focus) |

---

### Guards et navigation défensive

| # | Critère | Résultat attendu |
|---|---|---|
| CA-27 | `activeGameGuard` redirige vers `/dashboard` si `GameStateService.isPiloting()` est `false` à la navigation vers `/pilot/lobby` ou `/pilot/play` | Le guard est évalué à chaque navigation vers ces deux routes, pas vers `/pilot/results` (qui n'a que `authGuard`, pour ne pas intercepter la navigation automatique en `COMPLETED`, décision #88). `isPiloting()` est faux pour `null`, `COMPLETED` et `IN_ERROR` (décision #86). En `IN_ERROR`, le banner (CA-24 à CA-26) ne navigue pas et reste affiché sur `/pilot/play` ; une navigation fraîche vers `/pilot/lobby` ou `/pilot/play` est renvoyée vers `/dashboard` (décision #87) |
| CA-28 | `noActiveGameGuard` redirige vers `/pilot/lobby` si `GameStateService.status()` vaut `PENDING`, sinon vers `/pilot/play`, si `GameStateService.isPiloting()` est `true` à la navigation vers `/content/*` | Empêche l'accès au backoffice pendant une partie active. Même règle de destination que le bouton de la bannière (US-ANG-002 CA-8, décision #89) |
| CA-29 | Si `noActiveGameGuard` redirige, un toast informatif "Vous ne pouvez pas accéder au contenu pendant une partie" est affiché | L'utilisateur comprend pourquoi la navigation a été bloquée |
| CA-30 | `authGuard` redirige vers `/error` si `AuthService.isReady()` est `false` | Garde défensive — ne devrait pas arriver après un démarrage réussi |

---

### Tests d'intégration end-to-end (Sprint 8)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-31 | Scénario MCQ complet mocké : démarrage → `trigger_title` → `trigger_choices` → réponses → `all_answered` → `trigger_correction` → `trigger_next_question` → … → `COMPLETED` | Tous les signals de `GameStateService` sont dans l'état attendu à chaque étape |
| CA-32 | Scénario SPEED complet mocké : démarrage → `trigger_title` → `buzz_locked` → `validate_answer` → `question_result_summary` → `COMPLETED` | Idem |
| CA-33 | *(Réécrit le 2027-01-02, décision #350.)* Scénario de reconnexion en `QUESTION_OPEN` : coupure WebSocket → reconnexion → `game_state_sync` avec `remaining_seconds` et l'avancement de la question → chrono, votes, buzzeur ou correction à jour (US-ANG-008 CA-49, CA-93) | `game-state.progress.spec.ts` et `chrono.spec.ts` ; correction manquée prouvée contre le vrai hub par `e2e/pilot-resync.spec.ts`. `computeRemaining()` n'existe pas : le calcul de repli est dans `GameStateService` |
| CA-34 | Scénario de refresh token mocké : `token_expiring_soon` → `AuthService.refresh()` → `auth_refresh` → `auth_success` → nouveau `expires_in` | Le cycle complet est testé sans timer réel |

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code.

### `WebSocketService` — gestion complète des codes de fermeture

> Pour `4001`, le code ci-dessous est indicatif : la décision #303 fait foi (variante `invalid-credentials` via `ErrorService`, pas de `Router.navigate` direct ni de message en dur, aucun `close()`, aucune demande de token).
>
> Pour `4004`, le code ci-dessous est indicatif : le CA-26 de `US-ANG-001` et la décision #45 font foi (erreur `session-replaced` via `ErrorService`, pas de `Router.navigate` direct ni de message en dur, aucun `close()`, aucune demande de token).

```typescript
private handleClose(code: number): void {
  this.isConnected.set(false);
  this.isReconnecting.set(true);

  // Codes terminaux — pas de retry
  if (code === 4004) {
    this.router.navigate(['/error'], {
      state: { message: 'Cette session a été reprise dans un autre onglet.' }
    });
    return;
  }
  if (code === 4001) {
    this.router.navigate(['/error'], {
      state: { message: 'Erreur d\'authentification WebSocket.' }
    });
    return;
  }

  // Refresh requis avant retry
  if (code === 4002) {
    this.authService.refresh()
      .then(() => this.reconnect())
      .catch(() => this.scheduleReconnect());
    return;
  }

  // Tous les autres codes → backoff exponentiel
  this.scheduleReconnect();
}

private scheduleReconnect(): void {
  const delay = Math.min(1000 * Math.pow(2, this.attempt), 30_000);
  this.attempt++;
  timer(delay)
    .pipe(takeUntil(this.destroy$))
    .subscribe(() => this.reconnect());
}
```

### `computeRemaining()` — fonction pure utilitaire

```typescript
// src/app/core/utils/timer.utils.ts

/**
 * Calcule le temps restant en secondes depuis un horodatage de début.
 * Toujours dans l'intervalle [0, timeLimit].
 */
export function computeRemaining(startedAt: string, timeLimit: number): number {
  const elapsed = (Date.now() - new Date(startedAt).getTime()) / 1000;
  return Math.max(0, Math.min(timeLimit, timeLimit - elapsed));
}
```

```typescript
// timer.utils.spec.ts
describe('computeRemaining', () => {
  it('retourne le temps restant correct', () => {
    const startedAt = new Date(Date.now() - 10_000).toISOString(); // 10s écoulées
    expect(computeRemaining(startedAt, 30)).toBeCloseTo(20, 0);
  });

  it('ne retourne jamais une valeur négative', () => {
    const startedAt = new Date(Date.now() - 60_000).toISOString(); // 60s écoulées
    expect(computeRemaining(startedAt, 30)).toBe(0);
  });

  it('est plafonné à timeLimit si l\'horloge est désynchronisée', () => {
    const startedAt = new Date(Date.now() + 5_000).toISOString(); // dans le futur
    expect(computeRemaining(startedAt, 30)).toBe(30);
  });
});
```

### `GameStateService.dispatch()` — traitement de `game_state_sync`

```typescript
private onGameStateSync(msg: GameStateSyncMessage): void {
  // Sync complet incomplet ou mal typé, champs de partie sans game_id ni status, ou connected_buzzers
  // invalide : rejeté en entier, rien n'est appliqué, aucune exception (US-ANG-001 CA-20, décisions #41 à #43)
  if (!isValidFullSync(msg)) return;

  const { status, game_id, question_index, quiz_id, participants,
          connected_buzzers, started_at, time_limit } = msg;

  this._state.update(s => ({
    ...s,
    gameId:           game_id,
    status,
    quizId:           quiz_id,
    questionIndex:    question_index,
    participants:     participants.map(p => ({
      order:            p.order,
      name:             p.name,
      cumulative_score: p.cumulative_score
    })),
    connectedBuzzers: connected_buzzers,
    startedAt:        started_at ?? null,   // absents : remis à null (décision #40)
    timeLimit:        time_limit ?? null,
    remainingSeconds: started_at && time_limit
      ? computeRemaining(started_at, time_limit)
      : s.remainingSeconds
  }));

  // Réinitialisation si statut non-actif
  if (!['OPEN', 'PENDING', 'QUESTION_TITLE', 'QUESTION_OPEN',
         'QUESTION_BUZZED', 'QUESTION_CLOSED'].includes(status)) {
    this._state.set(INITIAL_STATE);
  }
}
```

### `ErrorComponent` — messages contextuels

```typescript
@Component({ ... })
export class ErrorComponent {
  protected readonly message = signal<string>(
    inject(Router).getCurrentNavigation()?.extras.state?.['message']
    ?? 'Une erreur inattendue s\'est produite.'
  );
}
```

### Structure des fichiers Sprint 8

```
src/app/
  core/
    utils/
      timer.utils.ts          ← computeRemaining() — fonction pure
      timer.utils.spec.ts     ← tests unitaires isolés
    services/
      auth.service.ts         ← compléter le cycle refresh (CA-9 à CA-13)
      websocket.service.ts    ← compléter les codes de fermeture (CA-5 à CA-8)
      game-state.service.ts   ← compléter dispatch game_state_sync (CA-14 à CA-20)
  error/
    error.component.ts        ← messages contextuels (CA-5, CA-6)
```

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Reconnexion automatique avec backoff exponentiel (1 s → 30 s max) | Reconnexion manuelle par l'utilisateur |
| Traitement différencié des codes de fermeture `4001`, `4002`, `4004` | Gestion du code `4003` (auth timeout — couvert par US-ANG-001) |
| Refresh proactif sur `token_expiring_soon` avec `auth_refresh` sur WS existant | Refresh token REST (YAGNI) |
| Refresh réactif sur `token_expired` avec reconnexion complète | |
| Restauration de l'état via `game_state_sync` pour tous les statuts | Restauration de l'historique des `question_result_summary` après reconnexion (YAGNI) |
| Recalcul du chrono via `computeRemaining()` (fonction pure testable) | Compensation de la latence réseau dans le chrono (YAGNI) |
| Gestion de `IN_ERROR` avec banner bloquant et accès aux résultats partiels | Récupération automatique de l'état `IN_ERROR` (impossible — le serveur a échoué) |
| Guards `activeGameGuard` et `noActiveGameGuard` avec toasts informatifs | |
| Tests d'intégration end-to-end (scénarios MCQ, SPEED, reconnexion, refresh) | Déploiement / CI-CD |

---

## 🔍 Points de vigilance

### `computeRemaining` — test avec `jest.useFakeTimers()`

Les tests de reconnexion impliquant des timers (`scheduleReconnect`, backoff) doivent utiliser `jest.useFakeTimers()` pour avancer le temps artificiellement. Sans cela, les tests attendraient jusqu'à 30 secondes réelles — inacceptable dans une suite CI. La fonction `computeRemaining()` étant pure (pas de `Date.now()` interne), elle peut être testée directement en passant un `startedAt` calculé à partir d'une date fixe.

### Pas de retry infini sans plafond

Le backoff est plafonné à 30 s mais la reconnexion est tentée indéfiniment — tant que l'utilisateur garde l'onglet ouvert. Sur un réseau WiFi local, une interruption prolongée est rare et l'utilisateur préfère que l'application reprenne seule plutôt que d'afficher une page d'erreur définitive.

### `game_state_sync` sans partie active

Le hub répond toujours à `request_game_state` après la reconnexion (US-ANG-001 CA-27), mais par un sync partiel (sans champ de partie) quand aucun sync complet n'existe : il vaut aussi bien « aucune partie » que « partie `PENDING`, `IN_ERROR` ou `COMPLETED` » (US-019 CA-15). Angular n'en tire donc aucune conclusion sur la partie : pas de délai d'attente, pas de `reset()` (CA-20). La détection d'une partie disparue attend `syncInitial()` (GET REST), bloqué tant que `GET /api/v1/games` n'existe pas.

### `IN_ERROR` — irréversible côté Angular

L'état `IN_ERROR` est terminal dans la machine à états du serveur. Angular ne peut pas en sortir via un message WebSocket — la seule issue est la suppression de la partie via `DELETE /api/v1/games/:id`. Le banner `IN_ERROR` ne propose donc pas de bouton "Réessayer" — ce serait trompeur.

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [US-ANG-001 — Initialisation](US-ANG-001-init-session.md) | Backoff exponentiel, `APP_INITIALIZER`, base du refresh |
| [US-ANG-008 — Pilotage](US-ANG-008-pilotage.md) | Reconnexion pendant le pilotage, banner `IN_ERROR` |
| [US-009 — Connexion WebSocket (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-009-websocket-connection.md) | Codes de fermeture `4001`–`4004` |
| [US-019 — Reprise après crash (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-019-game-recovery.md) | Format `game_state_sync` avec `started_at` et `time_limit` |
| [US-021 — Refresh JWT WebSocket (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-021-token-refresh.md) | Protocole `token_expiring_soon` / `auth_refresh` / `token_expired` |

---

**Dernière mise à jour** : 2026-12-19
**Statut** : Partiellement implémentée, socle `core/` sans aucun écran (vérifié dans `src/app` le 2026-11-24, `aef383d`). Existe : `WebSocketService` (`src/app/core/websocket/websocket.service.ts`) reprend la connexion avec un backoff plafonné à 30 s remis à 1 s à `auth_success` (CA-1, CA-2), appelle `AuthService.refresh()` avant la reprise sur `4002` (CA-7), mène à la page `session-replaced` sans reprise sur `4004` (CA-5), mène à la page `invalid-credentials` sans reprise sur `4001` (CA-6), et sur `token_expiring_soon` rafraîchit puis envoie `auth_refresh` sur la connexion existante, 3 essais à 5 s d'écart puis fermeture, une seule boucle par connexion (CA-9, CA-10, CA-12, CA-12b) ; `authGuard` (`src/app/core/authentication/auth.guard.ts`, CA-30) ; `GameStateService` (`src/app/core/game-state/game-state.service.ts`) restaure l'état d'un `game_state_sync` complet, ne remplace que les buzzers pour un sync partiel et garde l'état de partie sans sync (CA-14, CA-20, et la part « signal mis à jour » de CA-15 à CA-19). Absent : `isReconnecting()` et `isConnected()` (CA-3, CA-4), `computeRemaining` (CA-21 à CA-23), la navigation et la bannière `IN_ERROR` (CA-15, CA-18, CA-19, CA-24 à CA-26), `activeGameGuard`, `noActiveGameGuard` et `isPiloting()` (CA-27 à CA-29 ; `ToastService` existe, aucun appelant). Après `4002`, le refresh est tenté 3 fois à 5 s d'écart puis `/error` `connection-lost` (CA-8, décision #348).
**Sprint** : 8
