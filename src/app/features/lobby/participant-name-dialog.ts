import { DIALOG_DATA } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Icon } from '../../shared/ui/icon/icon';
import { NameDialog, NameDialogWording } from '../../shared/ui/name-dialog/name-dialog';

export const PARTICIPANT_NAME_DIALOG_TITLE_ID = 'participant-name-dialog-title';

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
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ParticipantNameDialog extends NameDialog<void> {
    readonly titleId = PARTICIPANT_NAME_DIALOG_TITLE_ID;
    readonly wording: NameDialogWording = { title: 'Renommer le participant', label: 'Nom du participant', submit: 'Enregistrer' };
    private readonly participant = inject<RenamedParticipant>(DIALOG_DATA);
    readonly name = signal(this.participant.name);

    protected clean(name: string): string {
        return name;
    }

    protected refusal(): string | null {
        return null;
    }

    protected isUnchanged(): boolean {
        return false;
    }

    protected send(): Promise<void> {
        return Promise.resolve();
    }

    protected failureMessage(): string {
        return '';
    }
}
