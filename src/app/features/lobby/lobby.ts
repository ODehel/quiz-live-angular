import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ToastService } from '../../core/toast/toast.service';
import { GameStateService } from '../../core/game-state/game-state.service';
import { GameService } from '../games/game.service';

// En français, 0 et 1 sont au singulier.
const plural = (count: number): string => (count > 1 ? 's' : '');

const TOAST_DURATION = 4000;

@Component({
    selector: 'app-lobby',
    templateUrl: './lobby.html',
    styleUrl: './lobby.scss',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Lobby {
    private readonly gameState = inject(GameStateService);
    private readonly games = inject(GameService);
    private readonly router = inject(Router);
    private readonly toast = inject(ToastService);
    private readonly confirmation = inject(ConfirmationService);

    private readonly starting = signal(false);
    private readonly deleting = signal(false);
    protected readonly busy = computed(() => this.starting() || this.deleting());
    protected readonly buzzers = this.gameState.connectedBuzzers;
    protected readonly participants = computed(() => this.gameState.state().participants);
    // Le N-ième participant est associé au N-ième buzzer connecté : affichage informatif, le hub fige l'association au démarrage (CA-9).
    protected readonly rows = computed(() => {
        const buzzers = this.buzzers();
        return this.participants().map((participant, index) => ({ ...participant, buzzer: buzzers.at(index) }));
    });
    protected readonly isReady = computed(() => this.buzzers().length >= this.participants().length);
    protected readonly readinessSubtitle = computed(() => {
        const connected = this.buzzers().length;
        const expected = this.participants().length;
        return `${connected} buzzer${plural(connected)} connecté${plural(connected)} sur ${expected} attendu${plural(expected)}`;
    });
    protected readonly participantCount = computed(() => `${this.participants().length} participant${plural(this.participants().length)}`);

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
            this.showError('Impossible de démarrer la partie');
            this.starting.set(false);
            return;
        }
        void this.router.navigate(['/pilot/play']);
    }

    private confirmsStartWithMissingBuzzers(): Promise<boolean> {
        return this.confirmation.ask({
            title: 'Lancer la partie maintenant ?',
            message: 'Le hub fige l\'association des buzzers au démarrage : un buzzer qui se connecte ensuite n\'a pas de place, et un participant sans buzzer ne peut pas jouer.',
            contextRows: [{ key: 'Buzzers connectés', value: `${this.buzzers().length} / ${this.participants().length}`, tone: 'warning' }],
            confirmLabel: 'Lancer maintenant',
            cancelLabel: 'Attendre encore',
            variant: 'info',
        });
    }

    protected async onCancelClick(): Promise<void> {
        const gameId = this.gameState.state().gameId;
        if (gameId === null) return;
        this.deleting.set(true);
        const confirmed = await this.confirmation.ask({
            title: 'Supprimer la partie en attente ?',
            confirmLabel: 'Supprimer',
            cancelLabel: 'Garder la partie',
            variant: 'destructive',
        });
        if (!confirmed) {
            this.deleting.set(false);
            return;
        }
        try {
            await this.games.delete(gameId);
        } catch {
            this.showError('La partie n\'a pas pu être annulée');
            this.deleting.set(false);
            return;
        }
        this.gameState.reset();
        this.toast.add({ message: 'Partie annulée', type: 'success', duration: TOAST_DURATION });
        void this.router.navigate(['/dashboard']);
    }

    private showError(message: string): void {
        this.toast.add({ message, type: 'error', duration: TOAST_DURATION });
    }
}
