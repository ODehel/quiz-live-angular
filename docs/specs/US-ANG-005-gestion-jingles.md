# US-ANG-005 — Gestion des jingles

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** uploader et supprimer des jingles dans le backoffice, et les diffuser vers les buzzers pendant une partie,
> **afin d'** animer mes sessions avec des sons personnalisés.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `SoundService` ≥ 80 %. Couverture `SoundListComponent` et `SoundPanelComponent` ≥ 70 %.

> **Jalon « sons et jingles »** (2026-12-06, [JALON-sons-et-jingles.md](JALON-sons-et-jingles.md), décisions #222 à #224) : CA-1 à CA-15 et CA-17 à CA-19 sont dans le jalon ; CA-16 (ciblage) était repoussé et est livré le 2026-12-30 (#343). CA-5 et CA-8 suivent les règles du hub : **wav seulement** (#225, qui remplace mp3, wav, ogg de #222), 10 Mo. Le panneau (CA-11 à CA-19) est monté dans `Play`, comme le bouton de classement (#218).

---

### Bibliothèque de jingles — `SoundListComponent`

#### Chargement initial

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | Au chargement, `GET /api/v1/sounds?page=1&limit=20` est appelé | Liste paginée triée par date décroissante |
| CA-2 | Chaque ligne affiche : nom du jingle, date d'upload | Pas d'aperçu audio inline — YAGNI |
| CA-3 | Si la liste est vide, un message d'invitation "Aucun jingle — uploadez votre premier jingle" est affiché | Pas de tableau vide |

> **Note du 2026-12-09** (`feat(sounds): list the jingles`, décision #228, constat reporté d'office, hors partie jouée) : le CDC est muet sur l'échec de `GET /api/v1/sounds` (CA-1). Il se traite comme sur la liste des quiz (US-ANG-004 CA-18) : toast d'erreur « Erreur lors du chargement » de 4 s ; après un premier échec, ni ligne, ni invitation (CA-3), ni paginateur ; un échec au changement de page garde la page affichée et se réessaie d'un clic. L'invitation de CA-3 ne s'affiche que si le hub compte zéro jingle (`total === 0`), jamais avant sa réponse ni sur échec.

> **Note du 2027-01-02** (décision #359) : après un premier échec, la page affiche aussi CA-24.

| # | Critère | Résultat attendu |
|---|---|---|
| CA-24 | Si aucune page n'a encore pu être chargée, « Impossible de charger les jingles. » s'affiche (`role="alert"`, `data-testid="sounds-error"`), avec un bouton « Réessayer » qui relance la même demande sans recharger la page | Même règle que US-ANG-004 CA-19. **Ajouté le 2027-01-02** (décision #359) |

#### Upload d'un jingle

| # | Critère | Résultat attendu |
|---|---|---|
| CA-4 | Un bouton "Uploader un jingle" ouvre un dialogue d'upload avec un champ nom et une zone de dépôt de fichier | Le nom est prérempli avec le nom du fichier sélectionné (sans extension), modifiable |
| CA-5 | Avant l'envoi, une validation locale vérifie que la taille du fichier est ≤ 10 Mo et que le fichier est un wav (MIME `audio/wav`, `audio/x-wav` ou `audio/wave`, ou extension `.wav`) | Message inline « Seuls les fichiers wav sont acceptés » ou « Fichier trop volumineux » — aucun appel réseau. Le fichier est envoyé avec le type `audio/wav` (#225) |
| CA-6 | Si valide, `POST /api/v1/sounds` est appelé avec `multipart/form-data` contenant `name` et `file` | En cas de `201` : la liste est rechargée, toast "Jingle ajouté", dialogue fermé |
| CA-7 | En cas de `409 SOUND_ALREADY_EXISTS` : message d'erreur inline "Un jingle porte déjà ce nom" | Le dialogue reste ouvert |
| CA-8 | En cas de `413 FILE_TOO_LARGE` retourné par le serveur : message d'erreur inline "Fichier trop volumineux" ; en cas de `400 INVALID_MEDIA_TYPE` : « Seuls les fichiers wav sont acceptés » (#225) | Le dialogue reste ouvert |

> **Note du 2026-12-10** (`feat(sounds): upload a jingle`, décisions #229 et #230, constats reportés d'office, hors partie jouée) : (1) le nom est obligatoire, 100 caractères au plus (comptés en points de code) une fois normalisé comme le hub (trim + suites de blancs fusionnées en un espace) ; sinon message inline « Nom invalide », aucun appel réseau ; une réponse `400 VALIDATION_ERROR` du hub affiche aussi « Nom invalide » inline, dialogue ouvert ; (2) « 10 Mo » = 10 × 1024 × 1024 octets (aligné sur le hub US-017 CA-8) ; un fichier d'exactement cette taille est accepté ; (3) tout autre échec du `POST` (500, réseau, code inconnu) : message inline « Erreur lors de l'envoi », dialogue ouvert.

#### Suppression

| # | Critère | Résultat attendu |
|---|---|---|
| CA-9 | Le bouton "Supprimer" ouvre `ConfirmDialogComponent` avec le nom du jingle | La confirmation est requise avant tout appel réseau |
| CA-10 | Après confirmation, `DELETE /api/v1/sounds/:id` est appelé | En cas de `204` : la liste est rechargée avec toast "Jingle supprimé" |

> **Note du 2026-12-10** (`feat(sounds): delete a jingle`, décisions #231 et #232, constats reportés d'office, hors partie jouée) : (1) tout échec du `DELETE` (`404 NOT_FOUND`, `500`, réseau, code inconnu) : toast d'erreur « Le jingle n'a pas pu être supprimé », durée 4 s, liste non rechargée ; (2) rechargement après `204` : la page affichée est gardée ; si elle devient vide, repli sur la dernière page (comme la liste des quiz, `fallBackOnLastPage`).

---

### Panneau de sons pendant le pilotage — `SoundPanelComponent`

Ce composant est intégré dans la colonne droite de `PlayComponent`. Il est visible à tous les états actifs de la partie.

#### Sons système

| # | Critère | Résultat attendu |
|---|---|---|
| CA-11 | Deux boutons sont affichés en permanence : "Attente" et "Suspense" | Ces sons sont déclenchables à tout moment pendant la partie |
| CA-12 | Un clic sur "Attente" envoie `{ "type": "trigger_system_sound", "sound_id": "WAITING" }` via `WebSocketService.send()` | Broadcast à tous les buzzers — pas de `targets` dans le message. La rangée porte la mention « À tous » avant les deux boutons (ajoutée le 2027-01-01, décision #347 : le bouton de ciblage, dans la rangée du jingle, ne les concerne pas) |
| CA-13 | Un clic sur "Suspense" envoie `{ "type": "trigger_system_sound", "sound_id": "SUSPENSE" }` via `WebSocketService.send()` | Broadcast à tous les buzzers — pas de `targets` dans le message. Même mention « À tous » que CA-12 (décision #347) |
| CA-14 | Si le serveur retourne `error { code: "UNKNOWN_SYSTEM_SOUND" }`, un toast d'erreur discret est affiché | Cas théoriquement impossible mais géré défensivement |

#### Diffusion d'un jingle personnalisé

| # | Critère | Résultat attendu |
|---|---|---|
| CA-15 | Un select liste les jingles disponibles, chargés depuis `SoundService.getAll()` au montage du composant | `GET /api/v1/sounds?limit=100` — liste complète sans pagination dans ce contexte |
| CA-16 | Dans la rangée du select de jingle, entre le select et « Envoyer » (aucune hauteur ajoutée : le classement de dix lignes tient), un bouton de ciblage (`.btn-secondary`) dont le libellé résume la cible : « Cibles : Tous » ou « Cibles : N buzzer(s) » (0 et 1 au singulier). Il porte `aria-haspopup="dialog"` et `aria-expanded` ; un clic ouvre un popover en superposition (`role="dialog"`, nom accessible `aria-label="Buzzers visés"` ; il ne change ni la hauteur du panneau ni celle de la colonne, n'est coupé par aucun `overflow`) avec les cases « Tous » (cochée par défaut) puis une par buzzer connecté (`GameState.connectedBuzzers`, nom d'utilisateur). Cocher un buzzer décoche « Tous » ; cocher « Tous » décoche les buzzers. Un buzzer qui se déconnecte disparaît de la liste et de la sélection (il n'y revient pas à sa reconnexion). Le popover se ferme à Échap (le focus revient au bouton) et à un clic hors du bouton et du popover ; il est atteint et parcouru au clavier. Tant que la liste des buzzers est inconnue (aucun `game_state_sync` accepté, socket non authentifiée, CA-13b), seule « Tous » est offerte. Sélection vide (« Tous » décochée, aucun buzzer coché) : « Envoyer » est désactivé, en plus de CA-18 et de la déconnexion du hub | *(réécrit le 2026-12-30, #343, choix d'Olivier ; **repoussé le 2026-12-06**, #223, tant qu'il n'y avait qu'un buzzer)* Les sons système (CA-12, CA-13) restent un broadcast. La maquette du panneau ne montre ni le bouton ni le popover : écart tranché par Olivier, maquette à réaligner (`DEBTS.md`). Le bouton dans la ligne rétrécit le select (87 px à 1440 × 900) : son texte est tronqué (`DEBTS.md`) |
| CA-17 | Un clic sur "Envoyer" envoie via `WebSocketService.send()` `{ "type": "play_sound", "sound_id": "<id>" }` quand « Tous » est cochée, sinon `{ "type": "play_sound", "sound_id": "<id>", "targets": ["<buzzer>", …] }` *(réécrit le 2026-12-06, #223, puis le 2026-12-30, #343)* | « Tous » : aucun champ `targets`, broadcast à tous les buzzers connectés. Sinon `targets` = les noms des buzzers cochés, dans l'ordre de la liste ; le hub ne livre qu'à ceux-là (hub US-017 CA-22) |
| CA-18 | Si aucun jingle n'est sélectionné dans le select, le bouton "Envoyer" est désactivé | `disabled` calculé depuis un `computed` local |
| CA-19 | Si le serveur retourne `error { code: "SOUND_NOT_FOUND" }` : toast d'erreur "Jingle introuvable sur le serveur" | Le jingle a peut-être été supprimé entre le chargement du composant et la diffusion |
| CA-20 | La modale d'envoi de jingle (« Uploader un jingle ») a pour nom accessible le texte de son titre | Le conteneur `role="dialog"` porte `aria-labelledby` pointant l'`id` du titre ; même règle que US-ANG-009 CA-20 |
| CA-21 | La modale de confirmation (`ConfirmDialogComponent`, partagée par toutes les confirmations) a pour nom accessible le texte de son titre | Vérifié sur « Supprimer le jingle ? » (CA-9) ; le lien suit le titre, pas son texte ; vaut pour toutes les confirmations (sept sites d'appel : liste des quiz, liste des questions, liste des jingles, liste des parties, annulation d'une partie, lobby, playground), qui passent par le même service |
| CA-22 | Quand la modale de confirmation (`ConfirmDialogComponent`, partagée par toutes les confirmations) affiche un message, sa description accessible est ce message | Le conteneur `role="dialog"` porte `aria-describedby` pointant l'`id` du message `[data-testid="message"]` ; sans message (absent ou vide), aucun `aria-describedby` n'est posé (jamais d'`id` pendant) ; vérifié sur « Supprimer le jingle ? » (CA-9) ; le nom accessible reste le titre (CA-21) ; vaut pour tous les appels (9 appels directs à `ConfirmationService.ask` : liste des quiz, des questions, des jingles, des parties, lobby ×2, playground ×3 ; plus 2 via `GameCancellation.run` : lobby, `pilot/play.ts`), qui passent par le même service ; l'annulation depuis le lobby (`onCancelClick`, `lobby.ts`) n'a pas de message : c'est le cas « sans message » réel, sans `aria-describedby` |
| CA-23 | La liste des jingles du panneau de pilotage (CA-15) a le même habillage que les autres listes déroulantes | **Ajouté le 2026-12-13** (choix d'Olivier aux cartes de la porte 1 de `feat(ui): align the form controls with the mockup`, décision #271) ; le pilotage n'a pas de maquette pour cette liste : celle des autres listes (`.field-select` de `quiz-buzzer-question-form.html`) est reprise. La copie locale du style de champ dans `sound-panel.scss` est remplacée par la classe globale `field-input` ; seule la place dans la rangée reste locale (`flex: 1`, `min-width: 0`). Comportement inchangé (CA-15, CA-17, CA-18). **Implémenté le 2026-12-13** (`feat(ui): align the form controls with the mockup`, décision #271) : `sound-panel.spec.ts`, `styles.spec.ts` ; vu dans un navigateur au banc (capture de la PR) |

> **Note du 2026-12-11** (`feat(pilot): play a jingle on the buzzers`, décision #233, **décision d'Olivier**, partie jouée) : le CDC est muet sur l'échec de `GET /api/v1/sounds` au montage du panneau (CA-15). Il se dit par un toast d'erreur « Erreur lors du chargement » de 4 s (même règle que la page des jingles, #228) ; le select reste vide et « Envoyer » désactivé (CA-18).

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code.

### `SoundService` — interface publique

```typescript
@Injectable({ providedIn: 'root' })
export class SoundService {
  getAll(params?: { page?: number; limit?: number }): Observable<PagedResponse<Sound>>;
  upload(name: string, file: File): Promise<Sound>;
  delete(id: string): Promise<void>;
}
```

### `SoundPanelComponent` — state local

```typescript
protected readonly gs          = inject(GameStateService);
protected readonly ws          = inject(WebSocketService);
private  readonly soundService = inject(SoundService);

protected readonly sounds          = signal<Sound[]>([]);
protected readonly selectedId      = signal<string | null>(null);
protected readonly selectedTargets = signal<string[] | null>(null);
protected readonly canSend         = computed(() => this.selectedId() !== null);
```

### Construction du message `play_sound`

```typescript
onSendJingle(): void {
  const id = this.selectedId();
  if (!id) return;
  const targets = this.selectedTargets();
  const msg: OutboundMessage = targets?.length
    ? { type: 'play_sound', sound_id: id, targets }
    : { type: 'play_sound', sound_id: id };
  this.ws.send(msg);
}
```

### Interface `Sound`

```typescript
export interface Sound {
  id:         string;
  name:       string;
  filename:   string;
  url:        string;
  created_at: string;
}
```

### Endpoints consommés

| Appel | Endpoint | US serveur | Contexte |
|---|---|---|---|
| Liste des jingles | `GET /api/v1/sounds` | US-017 | `SoundListComponent` et `SoundPanelComponent` |
| Upload | `POST /api/v1/sounds` | US-017 | `SoundListComponent` uniquement |
| Suppression | `DELETE /api/v1/sounds/:id` | US-017 | `SoundListComponent` uniquement |

### Messages WebSocket envoyés

| Message | Déclencheur | Contexte |
|---|---|---|
| `trigger_system_sound { sound_id: "WAITING" }` | Bouton "Attente" | `SoundPanelComponent` |
| `trigger_system_sound { sound_id: "SUSPENSE" }` | Bouton "Suspense" | `SoundPanelComponent` |
| `play_sound { sound_id, targets? }` | Bouton "Envoyer" | `SoundPanelComponent` |

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Upload de jingles (wav ≤ 10 Mo) avec validation locale | Prévisualisation audio dans le navigateur (YAGNI) |
| Liste paginée des jingles avec suppression | Renommage d'un jingle (pas de PUT côté serveur) |
| Sons système manuels `WAITING` et `SUSPENSE` depuis le pilotage | Tous les autres sons système (déclenchés automatiquement par le serveur) |
| Diffusion de jingles vers buzzers ciblés ou broadcast | Confirmation de lecture côté buzzer (hors périmètre Angular) |
| Rechargement de la liste jingles au montage de `SoundPanelComponent` | Rechargement en temps réel pendant le pilotage (YAGNI) |
| Gestion de `SOUND_NOT_FOUND` WebSocket avec toast | |
| Tests unitaires et d'intégration (couverture ≥ 70 %) | Déploiement / CI-CD |

---

## 🔍 Points de vigilance

### `SoundPanelComponent` — chargement unique au montage

La liste des jingles est chargée une seule fois au montage avec `limit=100`. Si un jingle est uploadé dans le backoffice pendant une partie en cours (scénario rare), il n'apparaîtra pas dans le select. Ce compromis est intentionnel (KISS).

### URL du jingle — relative vs absolue

Le serveur retourne une URL **relative** dans la réponse REST. C'est le serveur qui construit l'URL absolue lors de la diffusion WebSocket (`play_sound_url`) destinée aux buzzers. Angular ne manipule jamais l'URL absolue du fichier audio.

### Ciblage des buzzers — cohérence avec `GameStateService`

Si un buzzer se déconnecte entre le moment où l'utilisateur ouvre le select et celui où il clique "Envoyer", le serveur ignorera silencieusement le buzzer absent (`SOUND_TARGET_NOT_CONNECTED`).

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [US-ANG-001 — Initialisation](US-ANG-001-init-session.md) | `WebSocketService` |
| [US-017 — Gestion des jingles (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-017-jingles-management.md) | Endpoints REST et messages WebSocket |
| [US-018 — Sons système (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-018-system-sounds-trigger.md) | Format `trigger_system_sound` |

---

**Dernière mise à jour** : 2026-12-12
**Statut** : Implémentée. `feat(sounds): target the buzzers a jingle is sent to` (2026-12-30, décision #343, vu dans un navigateur au banc, pas encore avec une vraie carte) livre CA-16 et réécrit CA-17 : bouton de ciblage et popover de cases (« Tous » et une par buzzer connecté) dans `SoundPanel`, `targets` de `play_sound` (`OutboundMessage`) ; prouvé contre le vrai hub avec deux faux buzzers (`e2e/pilot-sound-targets.spec.ts`). Auparavant, `fix(ui): link the confirmation message to its dialog` (2026-12-12, décision #253, non vu dans un navigateur ni sur le hub réel) livre CA-22 (constat reporté d'office, le CDC était muet) : constante `CONFIRM_DIALOG_MESSAGE_ID` (`confirm-dialog.ts`), liée au message dans le gabarit et passée en `ariaDescribedBy` par `ConfirmationService.ask` seulement quand le message est non vide. Auparavant, `fix(ui): name the confirmation and jingle upload dialogs by their title` (2026-12-12, décision #252, non vu dans un navigateur ni sur le hub réel) livre CA-20 et CA-21 (constat reporté d'office, le CDC était muet) : constantes `SOUND_UPLOAD_DIALOG_TITLE_ID` (`sound-upload-dialog.ts`) et `CONFIRM_DIALOG_TITLE_ID` (`confirm-dialog.ts`), passées en `ariaLabelledBy` par `SoundList` et par `ConfirmationService.ask`. Auparavant, `feat(pilot): play a jingle on the buzzers` (2026-12-11, décisions #233 et #234, non vu dans un navigateur ni sur le hub réel) livre CA-15 et CA-17 à CA-19 : `SoundPanel` (`src/app/features/pilot/sound-panel.ts`) lit une page de 100 jingles au montage (`SoundService.getAll({ limit: 100 })`), les propose dans un select, envoie `play_sound` sans `targets` par « Envoyer » (désactivé sans choix) ; `Play` dit le refus `SOUND_NOT_FOUND` (« Jingle introuvable sur le serveur ») sans lever l'attente d'une commande de partie. Auparavant, `feat(sounds): delete a jingle` (2026-12-10, décisions #231 et #232, non vu dans un navigateur ni sur le hub réel) livre CA-9 et CA-10 : `SoundService.delete(id)` et une corbeille (« Supprimer le jingle ») sur chaque carte de `SoundList`, qui demande confirmation (`ConfirmationService`, `src/app/core/confirmation/`, comme `QuizList`) avant le `DELETE` ; restent CA-15 et CA-17 à CA-19 (tranche 6). Auparavant, `feat(sounds): upload a jingle` (2026-12-10, décisions #229 et #230, non vu dans un navigateur ni sur le hub réel) livre CA-4 à CA-8 : `SoundService.upload()` (fichier envoyé typé `audio/wav`), règles locales `src/app/features/sounds/sound-fields.ts`, dialogue `SoundUploadDialog` (`src/app/features/sounds/sound-upload-dialog.ts`, nommé sans suffixe `Component`) ouvert par le bouton « Uploader un jingle » de `SoundList` ; CA-9 et CA-10 (tranche 4), CA-15 et CA-17 à CA-19 (tranche 6) restaient à faire. Auparavant, `feat(sounds): list the jingles` (2026-12-09, décisions #227 et #228, non vu dans un navigateur ni sur le hub réel) livre CA-1 à CA-3 : `SoundService.getAll()` (`src/app/features/sounds/sound.service.ts`, alors `getAll` seul) et la page `SoundList` (`src/app/features/sounds/sound-list.ts`, nommée sans suffixe `Component` comme le reste du dépôt) sous `/content/sounds`, atteinte par le lien « Jingles » de la sidebar (US-ANG-002 CA-20) . Auparavant, par `feat(pilot): play the system sounds` : `SoundPanel` (`src/app/features/pilot/sound-panel.ts`, monté dans `Play`) livre CA-11 à CA-14 (décision #226) ; CA-15 à CA-19 ne sont pas livrés. Le reste de ce paragraphe date du 2026-11-25 et reste vrai sauf pour `SoundPanelComponent` et `trigger_system_sound`, et, depuis le 2026-12-09, pour `SoundService`, `SoundListComponent` (`SoundList`) et la route `/content/sounds`. Ancien statut : Spécifiée, non implémentée (vérifié dans `src/app` le 2026-11-24, `aef383d`) : ni `SoundService`, `SoundListComponent` ni `SoundPanelComponent`, aucune route des jingles (la route est spécifiée : `/content/sounds`, cible du lien « Jingles » de la sidebar, décisions #101 et #102 ; vérifié le 2026-11-25, `5582308`, toujours absente de `app.routes.ts`) ; le seul message sortant du WebSocket est `request_game_state` (`OutboundMessage`, `src/app/core/websocket/websocket.service.ts`), donc ni `trigger_system_sound` ni `play_sound` ne sont émis. Existe seulement `ConfirmDialogComponent` (`src/app/core/confirmation/`), que la spec cite et que seul `features/playground` appelle.
**Sprint** : 4
