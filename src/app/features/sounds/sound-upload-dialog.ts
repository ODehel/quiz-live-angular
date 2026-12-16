import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { hubCodeOf } from '../../core/hub/hub-code';
import { Icon } from '../../shared/ui/icon/icon';
import { cleanedName } from '../../shared/domain/quiz-name/quiz-name';
import { nameOf, UploadRefusal, uploadRefusal } from './sound-fields';
import { Sound, SoundService } from '../../core/sounds/sound.service';

export const SOUND_UPLOAD_DIALOG_TITLE_ID = 'sound-upload-dialog-title';

// Le message inline de chaque refus, qu'il soit jugé avant l'envoi ou rendu par le hub (CA-5, CA-8 ; nom : constat reporté d'office).
const REFUSAL_MESSAGES: Record<UploadRefusal | 'SOUND_ALREADY_EXISTS', string> = {
    VALIDATION_ERROR: 'Nom invalide',
    INVALID_MEDIA_TYPE: 'Seuls les fichiers wav sont acceptés',
    FILE_TOO_LARGE: 'Fichier trop volumineux',
    SOUND_ALREADY_EXISTS: 'Un jingle porte déjà ce nom',
};

// Tout autre échec (500, réseau, code inconnu) : constat reporté d'office.
const SEND_FAILED_MESSAGE = 'Erreur lors de l\'envoi';

function messageOf(code: unknown): string {
    return typeof code === 'string' && Object.hasOwn(REFUSAL_MESSAGES, code)
        ? REFUSAL_MESSAGES[code as keyof typeof REFUSAL_MESSAGES]
        : SEND_FAILED_MESSAGE;
}

@Component({
    templateUrl: './sound-upload-dialog.html',
    styleUrl: './sound-upload-dialog.scss',
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SoundUploadDialog {
    protected readonly titleId = SOUND_UPLOAD_DIALOG_TITLE_ID;
    private readonly sounds = inject(SoundService);
    // Fermé avec le jingle créé ; sans résultat quand le maître renonce.
    private readonly dialogRef: DialogRef<Sound> = inject(DialogRef);
    protected readonly name = signal('');
    protected readonly file = signal<File | null>(null);
    protected readonly error = signal<string | null>(null);
    private sending = false;

    protected cancel(): void {
        this.dialogRef.close();
    }

    protected onPick(event: Event): void {
        this.choose((event.target as HTMLInputElement).files?.[0]);
    }

    // Le navigateur ne laisse déposer que si `dragover` est empêché, et ouvrirait le fichier déposé si `drop` ne l'était pas.
    protected onDrop(event: DragEvent): void {
        event.preventDefault();
        this.choose(event.dataTransfer?.files[0]);
    }

    protected onNameInput(event: Event): void {
        this.name.set((event.target as HTMLInputElement).value);
    }

    // Le nom part normalisé comme le hub le stockera (US-017 CA-3).
    protected async onSubmit(): Promise<void> {
        const file = this.file();
        if (file === null || this.sending) return;
        const refusal = uploadRefusal(this.name(), file);
        if (refusal !== null) {
            this.error.set(REFUSAL_MESSAGES[refusal]);
            return;
        }
        this.sending = true;
        try {
            this.dialogRef.close(await this.sounds.upload(cleanedName(this.name()), file));
        } catch (error) {
            // Le dialogue reste ouvert : le maître corrige le nom ou le fichier et renvoie (CA-7, CA-8).
            this.error.set(messageOf(hubCodeOf(error)));
        } finally {
            this.sending = false;
        }
    }

    // Le nom est rempli d'après le fichier choisi, modifiable ensuite (CA-4) ; un choix vide ne change rien.
    private choose(file: File | undefined): void {
        if (file === undefined) return;
        this.file.set(file);
        this.name.set(nameOf(file));
    }
}
