import { DIALOG_DATA } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GameStateService } from '../../core/game-state/game-state.service';
import { GameService } from '../../core/games/game.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { cleanedName, PARTICIPANT_NAME_MESSAGES, participantNameProblems } from '../../shared/domain/participant-name/participant-names';
import { Icon } from '../../shared/ui/icon/icon';
import { NameDialog, refusalMessage, NameDialogWording } from '../../shared/ui/name-dialog/name-dialog';

export const PARTICIPANT_NAME_DIALOG_TITLE_ID = 'participant-name-dialog-title';

// Le message inline de chaque refus du hub (CA-39).
const HUB_MESSAGES: Record<string, string> = {
    VALIDATION_ERROR: 'Nom invalide',
    GAME_ALREADY_STARTED: 'La partie a déjà démarré',
};

// Le participant à renommer, tel que sa place le montre.
export interface RenamedParticipant {
    order: number;
    name: string;
}

// La modale de renommage d'un participant du lobby (US-ANG-007 CA-35 à CA-39), sur le modèle de celle des thèmes.
@Component({
    templateUrl: '../../shared/ui/name-dialog/name-dialog.html',
    styleUrl: '../../shared/ui/name-dialog/name-dialog.scss',
    imports: [Icon],
    // Gabarit et feuille partagés : sans cet attribut, Angular donne le même identifiant aux deux modales (NG0912).
    host: { 'data-name-dialog': 'participant' },
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ParticipantNameDialog extends NameDialog<void> {
    protected readonly titleId = PARTICIPANT_NAME_DIALOG_TITLE_ID;
    protected readonly wording: NameDialogWording = { title: 'Renommer le participant', label: 'Nom du participant', submit: 'Enregistrer' };
    private readonly participant = inject<RenamedParticipant>(DIALOG_DATA);
    protected readonly name = signal(this.participant.name);
    private readonly gameState = inject(GameStateService);
    private readonly games = inject(GameService);
    private readonly toast = inject(ToastService);

    protected clean(name: string): string {
        return cleanedName(name);
    }

    // Les règles de la création (CA-36) : le nom saisi est jugé après les AUTRES participants, un doublon est donc toujours le sien.
    protected refusal(cleaned: string, unchanged: boolean): string | null {
        if (unchanged) return null;
        const others = this.gameState.state().participants.filter(({ order }) => order !== this.participant.order);
        const problem = participantNameProblems([...others.map(({ name }) => name), cleaned]).at(-1);
        return problem ? PARTICIPANT_NAME_MESSAGES[problem] : null;
    }

    // Strictement : changer la casse est un renommage (CA-37).
    protected isUnchanged(cleaned: string): boolean {
        return cleaned === this.participant.name;
    }

    // Le lobby est mis à jour ici et non à la fermeture : une modale fermée avant la réponse ne perd pas un renommage accepté.
    protected async send(name: string): Promise<void> {
        await this.games.renameParticipant(this.gameState.state().gameId!, this.participant.order, name);
        this.gameState.renameParticipant(this.participant.order, name);
        this.toast.add({ message: 'Participant renommé', type: 'success', duration: TOAST_DURATION });
    }

    protected failureMessage(error: unknown): string {
        return refusalMessage(hubCodeOf(error), HUB_MESSAGES, 'Erreur lors du renommage');
    }
}
