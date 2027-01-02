# US-ANG-007 — Lobby d'attente et démarrage de partie

> **Jalon « première partie réelle »** : les CA nécessaires, repoussés ou réécrits pour une première partie réelle sont dans [`JALON-premiere-partie-reelle.md`](JALON-premiere-partie-reelle.md). Aucun CA de cette US n'est modifié, retiré ni renuméroté.

## 📋 Contexte projet

Voir [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) pour la description complète du projet et de ses quatre applications.

---

## 🎯 User Story

> **En tant que** maître de jeu,
> **je veux** surveiller les connexions des buzzers avant le démarrage, ajuster la liste des participants si besoin, puis lancer la partie quand tout est prêt,
> **afin de** démarrer dans les meilleures conditions avec tous les joueurs connectés.

---

## ✅ Critères d'acceptance

> 🧪 **Exigence de couverture** — Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md). Couverture `LobbyComponent` ≥ 70 %.

---

### Accès au lobby

| # | Critère | Résultat attendu |
|---|---|---|
| CA-1 | `/pilot/lobby` est accessible uniquement si `GameStateService.isPiloting()` est `true` | `activeGameGuard`, posé sur la route `pilot/lobby` (décision #88), redirige vers `/dashboard` si `isPiloting()` est `false` (aucune partie, `COMPLETED` ou `IN_ERROR`, décision #86) |
| CA-2 | Si le statut de la partie est `OPEN` ou un état `QUESTION_*` à l'arrivée sur `/pilot/lobby`, redirection immédiate vers `/pilot/play` | La partie a déjà démarré — le lobby n'est plus pertinent. Après un rechargement, le lobby ne s'affiche pas avant que le hub ait dit où en est la partie (décision #356) |
| CA-3 | Si le statut est `PENDING`, le lobby s'affiche normalement | Cas nominal |

---

### Affichage du lobby

#### En-tête

| # | Critère | Résultat attendu |
|---|---|---|
| CA-4 | Le nom du quiz associé à la partie est affiché | Issu de `GameStateService.state().quizId` enrichi via `QuizService.getById()` au montage |
| CA-5 | Le nombre de participants configurés est affiché | Issu de `GameStateService.state().participants.length` |

#### Mise en page (maquette)

Maquette : `docs/quiz-buzzer-lobby-10p.html` (zone de contenu), reprise par la décision #277 ; écarts écartés : instructions NFC, durée de partie, points max, durée de connexion des places, « Retour au setup », bouton « Exclure » des places (en dette). Le bouton « Renommer » est repris (CA-34), aussi sur les places en attente ou inconnues, où la maquette ne le montre pas. Éléments ajoutés sans la maquette : la consigne d'allumage (CA-31, CA-32) et la modale de renommage (CA-35).

| # | Critère | Résultat attendu |
|---|---|---|
| CA-27 | Le lobby montre une grille 5 × 2 de places (`.slots-grid`) : une place par participant, dans l'ordre de la partie, puis des places libres jusqu'à 10 (CA-12) | Place connectée (`.slot.connected`) : badge « Buzzer N », avatar à l'initiale du participant (`PlayerAvatar`), nom (texte, pas un champ), « Connecté » et username du buzzer associé (CA-9). Place en attente (`.slot.waiting`) : participant sans buzzer (CA-10) ou liste inconnue (CA-26), sans texte NFC ; sablier à la place de l'icône NFC, nom du participant et « Buzzer N » à la place du nom de couleur ; en liste inconnue, couleur du buzzer gardée et « — » en titre. Place libre : « Place libre », cercle pointillé, grisée. Ces quatre écarts à la maquette sont tranchés par Olivier (2026-12-14 21h00). Le participant d'ordre N prend la couleur `--buzzer-N` (`data-buzzer`, même règle que US-ANG-008 CA-70). Ajouté par décision #277 |
| CA-28 | Les buzzers « Sans place » (CA-25) sont listés sous la grille, un par ligne avec leur username et la mention orange « Sans place » ; aucun autre buzzer n'y est listé | `data-testid="buzzer-row"`, `buzzer-name`, `buzzer-no-seat`. Liste absente tant qu'aucun buzzer n'est sans place, et en liste inconnue (CA-26). Ajouté par décision #277 |
| CA-29 | L'en-tête montre un stepper inerte (Setup fait, Lobby & joueurs en cours, Pilotage à venir), le surtitre « Lobby ouvert », le nom du quiz en titre (`h1`) et « N questions » | Tant que le quiz n'est pas lu (lecture en cours ou en échec), le titre est « Lobby » et « N questions » est absent ; dès la lecture, le titre devient le nom du quiz. N = longueur de `question_ids` du quiz lu (`GET /api/v1/quizzes/:id` ne porte pas `question_summary`, hub US-008) ; 0 et 1 au singulier. Ajouté par décision #277 (choix d'Olivier) |
| CA-30 | Un compteur à droite de l'en-tête (`.lobby-counter`, `data-testid="readiness"`) montre le statut, N / M « Joueurs connectés » et une cellule de progression par participant | Statut « Prêt » (vert) si `connectedBuzzers.length >= participants.length`, « En attente » (orange, écart au violet de la maquette tranché par Olivier, 2026-12-14 21h00) sinon, « Inconnu » (neutre) en liste inconnue ; N = nombre de participants qui ont un buzzer connecté, jamais plus que M (le surplus est « Sans place », CA-25), M = nombre de participants ; libellé « Joueurs connectés » comme la maquette (choix d'Olivier, 2026-12-14 21h00) ; « — / M » en liste inconnue. Une cellule par participant, dans l'ordre, remplie à la couleur de son buzzer quand son buzzer est connecté, aucune en liste inconnue. `data-ready` `true`, `false` ou `unknown`. Ajouté par décision #277 |

#### Consigne d'allumage

La place d'un buzzer suit son ordre de connexion au hub (CA-9). Le hub ne retire un buzzer coupé net (sans fermeture WebSocket) qu'au bout de 90 à 120 s (ping toutes les 30 s, 3 ratés) ; reconnecté avant, il garde sa place. Un buzzer retiré puis reconnecté passe en fin de liste et les suivants remontent. La maquette n'a pas cet élément : écart tranché par Olivier (2026-12-21). La consigne est toujours présente dans le lobby ; aucune place n'est mise en évidence, l'affectation manuelle est hors périmètre.

| # | Critère | Résultat attendu |
|---|---|---|
| CA-31 | Tant que la disponibilité n'est pas « Prêt » (CA-6 : « En attente », ou « Inconnu » de CA-26), le lobby montre entre l'en-tête et la grille des places une consigne d'allumage (`data-testid="buzzer-order-hint"`) | Texte exact, pour les participants Charlie, Théo, Léa : « Allumez les buzzers un par un, dans cet ordre : 1 Charlie, 2 Théo, 3 Léa. Attendez « Connecté » avant d'allumer le suivant. » Tous les participants sont listés, dans l'ordre de la partie (numéro = ordre du participant), séparés par « , » |
| CA-32 | Quand la disponibilité est « Prêt » (CA-6), la même consigne (même `data-testid`) dit comment rattraper un buzzer mal placé | Texte exact : « Mal placé ? Éteignez-le et les suivants, attendez leurs places « En attente » (jusqu'à 2 min), puis rallumez dans l'ordre. » Elle repasse au texte de CA-31 dès que la disponibilité n'est plus « Prêt », sans rechargement |
| CA-33 | Dans une fenêtre de 1366 × 768, les deux rangées de places sont entièrement visibles au-dessus du pied d'actions, sans défiler, avec la consigne (CA-31, CA-32), de 3 à 10 participants, en attente comme « Prêt » | Obtenu par un resserrement des fenêtres de 880 px de haut ou moins (espaces, en-tête, places) : aucun élément retiré, aucun texte changé ; au-delà, mise en page inchangée. Vérifié au navigateur, pas par un test (jsdom ne calcule pas les styles) |

---

#### Disponibilité (compteur de l'en-tête)

| # | Critère | Résultat attendu |
|---|---|---|
| CA-6 | Le compteur de l'en-tête (CA-30) indique si le nombre de buzzers connectés est suffisant | « Prêt » (vert) si `connectedBuzzers.length >= participants.length`, « En attente » (orange, choix d'Olivier du 2026-12-14 21h00 contre le violet de la maquette) sinon. Réécrit par décision #277 (était une barre verte ou orange) |
| CA-7 | Le sous-titre indique le nombre de buzzers connectés et le nombre de participants attendus | Ex. : "3 buzzers connectés sur 3 attendus". Placé dans le pied d'actions, à gauche (décision #277) |
| CA-8 | Le compteur et le sous-titre se mettent à jour en temps réel sans rechargement | Source : `GameStateService.connectedBuzzers()` — signal mis à jour par `WebSocketService` |

#### Grille des places

| # | Critère | Résultat attendu |
|---|---|---|
| CA-9 | Chaque participant a sa place dans la grille (CA-27), dans l'ordre, avec son nom, le badge « Buzzer N » et le username du buzzer associé | Le N-ième participant est associé au N-ième buzzer connecté par ordre de connexion. Réécrit par décision #277 (était une liste) |
| CA-10 | Si moins de buzzers sont connectés que de participants, la place d'un participant sans buzzer est « En attente » (style `.slot.waiting`, texte neutre sans NFC) | Pas d'erreur bloquante — information visible sans empêcher le démarrage. Réécrit par décision #277 (était « Non connecté » en gris) |

#### Buzzers connectés

| # | Critère | Résultat attendu |
|---|---|---|
| CA-11 | Le username de chaque buzzer connecté est affiché : dans la place de son participant (CA-9), ou sous la grille s'il est sans place (CA-25, CA-28) | Source : `GameStateService.connectedBuzzers()`. Le panneau « Buzzers connectés » est retiré (décision #277) |
| CA-12 | Les places libres (jusqu'à 10) sont affichées grisées | Après les participants, sans couleur de buzzer, « Place libre » ; 10 places au total. Livré par décision #277 |
| CA-13 | La liste des buzzers se met à jour en temps réel | Réactif sur `GameStateService.connectedBuzzers()` — pas de polling |
| CA-25 | Un buzzer connecté dont le rang dépasse le nombre de participants est signalé « Sans place » sous la grille (CA-28) ; la disponibilité et le démarrage ne changent pas | Rang = index dans `connectedBuzzers()` (ordre de connexion), signalé quand `rang >= participants.length` (le N-ième participant a le N-ième buzzer, CA-9). Mention orange sur la ligne du buzzer, `data-testid="buzzer-no-seat"`, réactive (CA-13) : elle disparaît avec le surplus. Ni le compteur (CA-6, CA-30), ni le sous-titre (CA-7), ni la confirmation, ni le démarrage (CA-14) ne changent. Ajouté par décision #263 (CDC muet), réécrit par décision #277 (était dans le panneau des buzzers connectés) |
| CA-26 | Tant que la liste des buzzers est inconnue (aucun `game_state_sync` accepté encore reçu) ou que la socket du hub n'est pas authentifiée (`isConnected()` faux, reconnexion en cours comprise), le lobby ne montre aucun nombre de buzzers connectés | Règle propre au lobby (#264) : le dashboard (#72) ne masque que sur cause permanente (`isDisconnected()`) et garde la dernière liste pendant une reconnexion ; divergence assumée. Compteur NEUTRE : statut « Inconnu », « — / M », aucune cellule remplie (CA-30). Sous-titre exact : `Liste des buzzers inconnue, N participant(s) attendu(s)` (N = nombre de participants, accord « 0 et 1 au singulier » comme CA-7). Aucune ligne « Sans place » (CA-28). Chaque place de participant affiche « — » à la place de « En attente » (CA-10), aucune n'est connectée. Dès qu'un sync est accepté / que la socket est de nouveau authentifiée, l'affichage normal (CA-6 à CA-10, CA-25, CA-27 à CA-30) revient sans rechargement. Adapté par décision #277 |
| CA-26b | Dans cet état, la liste est considérée NON PRÊTE : le clic sur « Démarrer la partie » ouvre la confirmation existante (CA-14), dont la ligne « Buzzers connectés » affiche `— / N` ; confirmer démarre la partie, annuler la laisse en PENDING | Le démarrage reste possible, jamais désactivé ni bloqué (choix d'Olivier). Hors périmètre : `expectedAnswerCount` (M du jeu), non touché. Inchangé par décision #277 |

---

### Actions dans le lobby

#### Démarrage de la partie

| # | Critère | Résultat attendu |
|---|---|---|
| CA-14 | Le bouton "Démarrer la partie" est toujours visible et cliquable, quelle que soit la readiness | La readiness est informative — elle n'empêche pas le démarrage |
| CA-15 | Un clic sur "Démarrer la partie" appelle `POST /api/v1/games/:id/start` | L'ID est lu depuis `GameStateService.state().gameId` |
| CA-16 | En cas de `200 OK`, Angular attend la réception de `game_state_sync` avec `status: 'OPEN'` avant de naviguer | La transition côté Angular est pilotée par le WebSocket, pas par la réponse REST |
| CA-17 | À la réception de `game_state_sync` avec `status: 'OPEN'`, navigation vers `/pilot/play` | Déclenchée par un `effect()` sur `GameStateService.status()` dans `LobbyComponent` |
| CA-18 | En cas d'erreur réseau ou `5xx` lors du POST : toast d'erreur "Impossible de démarrer la partie" | Le bouton redevient actif — pas de navigation |

#### Annulation de la partie

| # | Critère | Résultat attendu |
|---|---|---|
| CA-19 | Le bouton "Annuler la partie" est visible dans le lobby | Toujours présent |
| CA-20 | Un clic ouvre `ConfirmDialogComponent` avec le message "Supprimer la partie en attente ?" | La confirmation est requise |
| CA-21 | Après confirmation, `DELETE /api/v1/games/:id` est appelé | En cas de `204` : `GameStateService.reset()` est appelé, navigation vers `/dashboard` avec toast "Partie annulée", même destination que « Abandonner la partie » du pilotage (US-ANG-008) *(réécrit le 2026-12-15, décision #288 ; confirme #146 : le texte d'origine, `/games`, est périmé)* |
| CA-22 | En cas d'erreur réseau ou `5xx` : toast d'erreur générique | Le dialog se ferme — pas de navigation |

#### Renommer un participant

Le hub sait renommer un participant d'une partie `PENDING` (US-010 CA-37 à CA-41) et n'émet aucun message (sa décision #224). « Exclure » reste hors périmètre (en dette). Choix d'Olivier du 2026-12-27 : une fenêtre modale, et le crayon sur toutes les places avec un joueur.

| # | Critère | Résultat attendu |
|---|---|---|
| CA-34 | Chaque place d'un participant (connectée, en attente, liste des buzzers inconnue) porte un bouton crayon ; une place libre n'en a pas | `title="Renommer"`, `aria-label="Renommer <nom>"`, icône crayon (style `.slot-action` de la maquette), caché au repos, visible au survol de la place et au focus clavier. La maquette ne le montre que sur les places connectées : écart tranché par Olivier (2026-12-27) |
| CA-35 | Le crayon ouvre une modale de renommage (choix d'Olivier, 2026-12-27 ; absente de la maquette) | Titre « Renommer le participant », champ « Nom du participant » prérempli du nom actuel et focalisé, boutons « Annuler » et « Enregistrer », croix « Fermer ». Échap, « Annuler » et la croix ferment sans appel réseau |
| CA-36 | À la soumission, le nom, espaces de bord retirés, suit les règles de la création de partie ; le bouton reste actif | « Le nom est obligatoire », « 50 caractères maximum », « Ce nom est déjà utilisé » (comparé aux AUTRES participants, casse ignorée), message en ligne, aucun appel |
| CA-37 | Nom nettoyé strictement identique au nom actuel | Aucun appel, la modale se ferme, aucun toast. Changer seulement la casse est un renommage |
| CA-38 | Sinon `PATCH /api/v1/games/:id` avec `{ "participants": [{ "order": N, "name": "<nom>" }] }` | `200` : la place et la consigne d'allumage (CA-31) montrent le nouveau nom sans rechargement, buzzers et places inchangés, toast « Participant renommé », modale fermée. Un seul appel par envoi (double clic compris) |
| CA-39 | Refus du hub | La modale reste ouverte et peut être renvoyée. `400 VALIDATION_ERROR` : « Nom invalide » ; `409 GAME_ALREADY_STARTED` : « La partie a déjà démarré » ; tout autre échec (404, 500, réseau) : « Erreur lors du renommage » |
| CA-40 | Tant que le démarrage ou la suppression de la partie est en cours (confirmation ouverte comprise), les crayons sont désactivés | Même condition que la désactivation de « Démarrer la partie » et « Annuler la partie » : un démarrage ou une suppression refusé ou abandonné les réactive. Crayon grisé, sans effet au survol |

---

### Reconnexion WebSocket pendant le lobby

| # | Critère | Résultat attendu |
|---|---|---|
| CA-23 | Si le WebSocket se reconnecte en `PENDING`, l'état de partie en mémoire est conservé et la réponse partielle à `request_game_state` (US-ANG-001 CA-27, CA-31) remplace les buzzers connectés | Le lobby reste affiché, participants inchangés, buzzers resynchronisés. Le hub n'envoie aucun sync `PENDING` (US-019 CA-15). Rechargement de page en `PENDING` : ⛔ bloqué, `GET /api/v1/games` absent du hub (US-ANG-001 CA-17 à CA-19) |
| CA-24 | Si un `game_state_sync` complet dit `OPEN` ou un état `QUESTION_*` pour la partie du lobby, navigation automatique vers `/pilot/play` | **Livré le 2027-01-02 (décision #351, qui rouvre #195 point 3).** Cas réel : le hub a démarré la partie mais la réponse de `/start` s'est perdue avec le réseau ; à la reconnexion le hub redit la partie. L'état est repris du sync comme après un rechargement (US-ANG-001 CA-36). Toute modale ouverte sur le lobby se ferme. Une réponse de `/start` arrivée après le sync ne change rien : ni retour à `OPEN`, ni toast d'erreur si elle échoue. Le sync d'une autre partie est ignoré |

---

## 🔧 Spécifications techniques

Voir [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) pour la stack complète, les principes et les conventions de code.

### `LobbyComponent` — structure

```typescript
@Component({
  selector: 'app-lobby',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LobbyComponent {
  protected readonly gs         = inject(GameStateService);
  private  readonly ws          = inject(WebSocketService);
  private  readonly gameService = inject(GameService);
  private  readonly quizService = inject(QuizService);
  private  readonly router      = inject(Router);

  protected readonly quizName  = signal<string | null>(null);
  protected readonly isStarting = signal(false);
  protected readonly isDeleting = signal(false);

  protected readonly isReady = computed(() =>
    this.gs.connectedBuzzers().length >= this.gs.state().participants.length
  );

  protected readonly participantsWithBuzzer = computed(() => {
    const participants = this.gs.state().participants;
    const buzzers      = this.gs.connectedBuzzers();
    return participants.map((p, i) => ({
      ...p,
      buzzerUsername: buzzers[i] ?? null
    }));
  });

  constructor() {
    if (this.gs.status() !== 'PENDING') {
      this.router.navigate(['/pilot/play']);
      return;
    }

    const quizId = this.gs.state().quizId;
    if (quizId) {
      this.quizService.getById(quizId)
        .pipe(takeUntilDestroyed(inject(DestroyRef)))
        .subscribe(q => this.quizName.set(q.name));
    }

    effect(() => {
      const s = this.gs.status();
      if (s === 'OPEN' || s?.startsWith('QUESTION_')) {
        this.router.navigate(['/pilot/play']);
      }
    }, { injector: inject(Injector) });
  }

  async onStartGame(): Promise<void> {
    const gameId = this.gs.state().gameId;
    if (!gameId) return;
    this.isStarting.set(true);
    try {
      await this.gameService.start(gameId);
      // Navigation déclenchée par l'effect() sur game_state_sync WebSocket
    } catch {
      this.isStarting.set(false);
    }
  }

  async onDeleteGame(): Promise<void> {
    const gameId = this.gs.state().gameId;
    if (!gameId) return;
    this.isDeleting.set(true);
    try {
      await this.gameService.delete(gameId);
      this.gs.reset();
      this.router.navigate(['/dashboard']);
    } catch {
      this.isDeleting.set(false);
    }
  }
}
```

### `GameService.start()` — transition `PENDING → OPEN`

```typescript
async start(id: string): Promise<Game> {
  return firstValueFrom(
    this.http.post<Game>(`${this.baseUrl}/${id}/start`, {})
  );
}
```

### Endpoints consommés

| Appel | Endpoint | US serveur | Contexte |
|---|---|---|---|
| Nom du quiz | `GET /api/v1/quizzes/:id` | US-008 | Affichage du nom en en-tête |
| Démarrage | `POST /api/v1/games/:id/start` | US-010 | Bouton "Démarrer" |
| Suppression | `DELETE /api/v1/games/:id` | US-010 | Bouton "Annuler" |
| Renommage | `PATCH /api/v1/games/:id` | US-010 | Modale « Renommer le participant » (CA-38) |

### Messages WebSocket traités (via `GameStateService`)

| Message reçu | Effet côté Angular |
|---|---|
| `game_state_sync` partiel, sans champ de partie (réponse à `request_game_state`) | Remplace les buzzers connectés — participants et lobby inchangés |
| `game_state_sync { status: 'OPEN' }` | Transition vers `/pilot/play` via `effect()` |
| `auth_success { role: 'buzzer' }` | `GameStateService.addConnectedBuzzer(username)` |
| Déconnexion buzzer | `GameStateService.removeConnectedBuzzer(username)` |

---

## 📐 Périmètre

| Inclus | Exclu |
|---|---|
| Affichage temps réel des buzzers connectés | Limitation du démarrage si buzzers insuffisants |
| Compteur de disponibilité informatif | Attribution forcée buzzers ↔ participants (YAGNI) |
| Démarrage via `POST /api/v1/games/:id/start` | Démarrage automatique si tous connectés (YAGNI) |
| Navigation automatique sur `game_state_sync { status: 'OPEN' }` | Exclusion d'un participant depuis le lobby (en dette) |
| Annulation de la partie avec `DELETE` | Annulation depuis l'écran de pilotage |
| Reconnexion WebSocket transparente | Reconnexion manuelle explicite |
| Renommage d'un participant avec `PATCH` (CA-34 à CA-40) | |
| Tests unitaires et d'intégration (couverture ≥ 70 %) | Déploiement / CI-CD |

---

## 🔍 Points de vigilance

### Navigation déclenchée par le WebSocket, pas par le REST

Le `POST /api/v1/games/:id/start` est une instruction au serveur — Angular ne navigue **pas** immédiatement après la réponse `200 OK`. La navigation est déclenchée par l'`effect()` réagissant à `GameStateService.status()`, mis à jour par `game_state_sync`. Ce délai garantit que l'état local est synchronisé avec l'état serveur avant que `PlayComponent` ne se monte.

### `effect()` dans le constructeur — pattern Angular 18

L'utilisation de `effect()` dans un constructeur requiert `{ injector: inject(Injector) }`. Sans ce paramètre, Angular lève une erreur car les effects doivent être créés dans un contexte d'injection.

### Association participant ↔ buzzer — caractère informatif

L'association entre le N-ième participant et le N-ième buzzer est une convention d'affichage. Le serveur gère uniquement des usernames — il ne connaît pas quelle instance de buzzer physique correspond à quel participant.

---

## 🔗 Documents liés

| Document | Contenu |
|---|---|
| [VISION.md](https://github.com/ODehel/quiz-live-server/blob/main/docs/shared/VISION.md) | Description complète du projet |
| [CONVENTIONS-TECHNIQUES-ANGULAR.md](CONVENTIONS-TECHNIQUES-ANGULAR.md) | Stack, principes, conventions de code |
| [US-ANG-001 — Initialisation](US-ANG-001-init-session.md) | `WebSocketService`, `GameStateService` |
| [US-ANG-006 — Liste des parties et création](US-ANG-006-liste-parties-creation.md) | Flux précédent |
| [US-ANG-008 — Pilotage](US-ANG-008-pilotage.md) | Suite immédiate après démarrage |
| [US-010 — CRUD des parties (serveur)](https://github.com/ODehel/quiz-live-server/blob/main/docs/specs/US-010-game-crud.md) | Endpoints POST start et DELETE |

---

**Dernière mise à jour** : 2026-12-27
**Statut** : Partiellement implémentée par `feat(lobby): see the connected buzzers and start the game`. Livrés : CA-1, CA-2 (`startedGameGuard`, décision #254), CA-3, CA-4 (nom du quiz, décision #255, en titre depuis #277), CA-5 à CA-11, CA-13 à CA-15, CA-18 à CA-20 et CA-22 ; CA-16, CA-17 et CA-21 selon le jalon (la réponse `200` de `/start` pose `OPEN` et la navigation, le retour va au dashboard) ; CA-23 par `GameStateService` et la réactivité du lobby. CA-25 (« Sans place », `feat(lobby): flag the buzzers without a seat`, décision #263). CA-26 et CA-26b (liste des buzzers inconnue ou socket non authentifiée : compteur neutre, « — », démarrage par la confirmation ; `fix(lobby): read the unknown buzzer list`, décision #264). Lobby aligné sur la maquette `quiz-buzzer-lobby-10p.html` par `feat(lobby): align the lobby with the mockup` (décision #277) : CA-27 à CA-30 ajoutés, CA-6, CA-9 à CA-11 et CA-25 réécrits, CA-26 adapté, CA-12 livré (places libres) ; vu dans Chromium à 1440 × 900. CA-31 et CA-32 (consigne d'allumage, `feat(lobby): explain the order to turn the buzzers on`, décision #320) et CA-33 (deux rangées visibles à 1366 × 768, même session). CA-34 à CA-39 (renommer un participant, `feat(lobby): rename a participant of a pending game`, décision #335). CA-24 (le pilotage s'ouvre quand le hub dit la partie démarrée, `fix(lobby): open the play page when the hub reports an open game`, décision #351), prouvé aussi contre le vrai hub (`e2e/lobby-started-game.spec.ts`). Le code est dans `src/app/features/lobby/`, `core/game-state/active-game.guard.ts`, `GameService.start()` et `delete()`, `GameStateService.applyStart()` et `reset()`. Les textes et comportements que ce document ne fixe pas sont dans les décisions #152 à #155. CA-21 (retour au dashboard plutôt qu'à `/games`) : décisions #146 et #288 ; l'annulation est partagée avec l'abandon du pilotage par `GameCancellation` (décisions #165 et #166).
**Sprint** : 5
