import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ToastService } from '../../core/toast/toast.service';
import { GameStateService } from '../../core/game-state/game-state.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { GameCancellation } from '../../core/games/game-cancellation';
import { GameService } from '../../core/games/game.service';
import { QuizService } from '../../core/quizzes/quiz.service';
import { MAX_PARTICIPANTS } from '../../shared/domain/participant-name/participant-names';
import { Icon } from '../../shared/ui/icon/icon';
import { PilotFooter } from '../../shared/ui/pilot-footer/pilot-footer';
import { LobbySlot, SlotPlayer } from './lobby-slot';
import { PARTICIPANT_NAME_DIALOG_TITLE_ID, ParticipantNameDialog, RenamedParticipant } from './participant-name-dialog';

// En français, 0 et 1 sont au singulier.
const plural = (count: number): string => (count > 1 ? 's' : '');

@Component({
    selector: 'app-lobby',
    imports: [Icon, PilotFooter, LobbySlot],
    templateUrl: './lobby.html',
    styleUrl: './lobby.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Lobby {
    private readonly gameState = inject(GameStateService);
    private readonly webSocket = inject(WebSocketService);
    private readonly games = inject(GameService);
    private readonly cancellation = inject(GameCancellation);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly quizzes = inject(QuizService);
    private readonly dialog = inject(Dialog);
    // `quizId` est posé par `initFromGame` : `activeGameGuard` n'ouvre la route qu'en partie.
    // Le quiz est lu une fois à l'entrée (décision #217, comme l'écran de jeu) ; lecture en cours ou en échec : aucun nom, aucun toast.
    private readonly quiz = toSignal(
        this.quizzes.getById(this.gameState.state().quizId!).pipe(catchError(() => of(null))),
        { initialValue: null },
    );
    // Le titre est le nom du quiz dès qu'il est lu, « Lobby » avant ou à défaut (CA-29, décision #277).
    protected readonly title = computed(() => this.quiz()?.name ?? 'Lobby');
    // Le nombre de questions du quiz lu : `GET /quizzes/:id` ne porte pas `question_summary` (hub US-008), le total est la longueur de `question_ids`, comme au dashboard et au jeu.
    protected readonly questionCount = computed(() => {
        const quiz = this.quiz();
        if (quiz === null) return null;
        const count = quiz.question_ids.length;
        return { count, unit: `question${plural(count)}` };
    });

    private readonly starting = signal(false);
    private readonly deleting = signal(false);
    protected readonly busy = computed(() => this.starting() || this.deleting());
    // Liste « inconnue » (CA-26) : aucun sync accepté encore, ou socket non authentifiée (reconnexion comprise, donc `isConnected` et non `isDisconnected`, qui ne couvre que les causes permanentes ; divergence assumée avec le dashboard, décision #264). `connectedBuzzers()` vaut `[]` dans le premier cas et reste périmé dans le second : on ne le lit pas.
    protected readonly unknown = computed(() => !this.gameState.buzzersKnown() || !this.webSocket.isConnected());
    protected readonly buzzers = computed(() => (this.unknown() ? [] : this.gameState.connectedBuzzers()));
    protected readonly participants = computed(() => this.gameState.state().participants);
    // Le N-ième participant est associé au N-ième buzzer connecté : affichage informatif, le hub fige l'association au démarrage (CA-9).
    protected readonly rows = computed(() => {
        const buzzers = this.buzzers();
        return this.participants().map((participant, index): SlotPlayer => {
            const buzzer = buzzers.at(index);
            // Un slot est connecté quand son participant a un buzzer, en attente sinon ; liste inconnue : aucun n'est connecté (CA-10, CA-26).
            const state = this.unknown() ? 'unknown' : buzzer === undefined ? 'waiting' : 'connected';
            return { order: participant.order, name: participant.name, buzzer, state };
        });
    });
    // Les places sans participant, grisées après les participants jusqu'à dix (CA-12), le maximum d'une partie : seul leur nombre compte.
    protected readonly freeSlots = computed(() => Array.from({ length: MAX_PARTICIPANTS - this.participants().length }));
    // Un buzzer dont le rang (ordre de connexion) dépasse le nombre de participants n'a pas de place (CA-25) : listé sous la grille, sans effet sur la disponibilité ni sur le démarrage.
    protected readonly seatlessBuzzers = computed(() => this.buzzers().slice(this.participants().length));
    // Liste inconnue : non prête, la confirmation de démarrage s'ouvre (CA-26b).
    protected readonly isReady = computed(() => !this.unknown() && this.buzzers().length >= this.participants().length);
    // `data-ready` : `true`, `false`, ou `unknown` (barre neutre, CA-26).
    protected readonly readiness = computed(() => (this.unknown() ? 'unknown' : String(this.isReady())));
    protected readonly readinessSubtitle = computed(() => {
        const expected = this.participants().length;
        if (this.unknown()) return `Liste des buzzers inconnue, ${expected} participant${plural(expected)} attendu${plural(expected)}`;
        const connected = this.buzzers().length;
        return `${connected} buzzer${plural(connected)} connecté${plural(connected)} sur ${expected} attendu${plural(expected)}`;
    });
    // La place suit l'ordre de connexion au hub (CA-9) : la consigne donne l'ordre d'allumage, les participants numérotés par leur ordre (CA-31). Une fois « Prêt », elle dit comment rattraper un buzzer mal placé (CA-32).
    protected readonly orderHint = computed(() => {
        if (this.isReady()) return 'Mal placé ? Éteignez-le et les suivants, attendez leurs places « En attente » (jusqu\'à 2 min), puis rallumez dans l\'ordre.';
        const order = this.participants().map(participant => `${participant.order} ${participant.name}`).join(', ');
        return `Allumez les buzzers un par un, dans cet ordre : ${order}. Attendez « Connecté » avant d'allumer le suivant.`;
    });
    // Le compteur de l'en-tête (CA-30) : « Prêt », « En attente » ou « Inconnu », et N joueurs connectés sur M participants (« — » en liste inconnue, CA-26).
    protected readonly readinessStatus = computed(() => {
        if (this.unknown()) return 'Inconnu';
        return this.isReady() ? 'Prêt' : 'En attente';
    });
    // N = participants dont la place a un buzzer : jamais plus que M, le surplus est « Sans place » (CA-25, choix d'Olivier du 2026-12-14).
    protected readonly connectedCount = computed(() =>
        (this.unknown() ? '—' : String(this.rows().filter(row => row.state === 'connected').length)));

    constructor() {
        // La partie a démarré, dit par la réponse de `/start` (CA-17) ou par un `game_state_sync` (CA-24) : le lobby n'est plus pertinent, ni la modale ouverte sur lui (CDK ne la ferme
        // qu'au retour du navigateur).
        effect(() => {
            if (!this.gameState.isActive()) return;
            this.dialog.closeAll();
            void this.router.navigate(['/pilot/play']);
        });
    }

    // La modale renomme elle-même (CA-38) : le lobby n'attend aucun résultat.
    protected openRenameDialog({ order, name }: RenamedParticipant): void {
        this.dialog.open(ParticipantNameDialog, { ariaLabelledBy: PARTICIPANT_NAME_DIALOG_TITLE_ID, data: { order, name } });
    }

    protected async onStartClick(): Promise<void> {
        const gameId = this.gameState.state().gameId;
        if (gameId === null) return;
        this.starting.set(true);
        if (!this.isReady() && !await this.confirmsStartWithMissingBuzzers()) {
            this.starting.set(false);
            return;
        }
        try {
            this.gameState.applyStart(await this.games.start(gameId));
        } catch {
            // La réponse s'est perdue, mais un `game_state_sync` a dit la partie démarrée : rien n'a échoué (CA-24).
            if (this.gameState.isActive()) return;
            this.showError('Impossible de démarrer la partie');
            this.starting.set(false);
        }
    }

    private confirmsStartWithMissingBuzzers(): Promise<boolean> {
        return this.confirmation.ask({
            title: 'Lancer la partie maintenant ?',
            message: 'Le hub fige l\'association des buzzers au démarrage : un buzzer qui se connecte ensuite n\'a pas de place, et un participant sans buzzer ne peut pas jouer.',
            contextRows: [{ key: 'Buzzers connectés', value: `${this.connectedCount()} / ${this.participants().length}`, tone: 'warning' }],
            confirmLabel: 'Lancer maintenant',
            cancelLabel: 'Attendre encore',
            variant: 'info',
        });
    }

    protected async onCancelClick(): Promise<void> {
        const gameId = this.gameState.state().gameId;
        if (gameId === null) return;
        this.deleting.set(true);
        const cancelled = await this.cancellation.run(gameId, {
            title: 'Supprimer la partie en attente ?',
            confirmLabel: 'Supprimer',
            cancelLabel: 'Garder la partie',
            variant: 'destructive',
        });
        if (!cancelled) this.deleting.set(false);
    }

    private showError(message: string): void {
        this.toast.error(message);
    }
}
