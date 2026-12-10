import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { cleanedName } from '../quizzes/quiz-fields';
import { nameOf, UploadRefusal, uploadRefusal } from './sound-fields';
import { Sound, SoundService } from './sound.service';

// Le message inline de chaque refus, qu'il soit jugé avant l'envoi ou rendu par le hub (CA-5, CA-8 ; nom : constat reporté d'office).
const REFUSAL_MESSAGES: Record<UploadRefusal, string> = {
    VALIDATION_ERROR: 'Nom invalide',
    INVALID_MEDIA_TYPE: 'Seuls les fichiers wav sont acceptés',
    FILE_TOO_LARGE: 'Fichier trop volumineux',
};

@Component({
    templateUrl: './sound-upload-dialog.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SoundUploadDialog {
    private readonly sounds = inject(SoundService);
    // Fermé avec le jingle créé ; sans résultat quand le maître renonce.
    private readonly dialogRef: DialogRef<Sound> = inject(DialogRef);
    protected readonly name = signal('');
    protected readonly file = signal<File | null>(null);
    protected readonly error = signal<string | null>(null);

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
        if (file === null) return;
        const refusal = uploadRefusal(this.name(), file);
        if (refusal !== null) {
            this.error.set(REFUSAL_MESSAGES[refusal]);
            return;
        }
        const sound = await this.sounds.upload(cleanedName(this.name()), file);
        this.dialogRef.close(sound);
    }

    // Le nom est rempli d'après le fichier choisi, modifiable ensuite (CA-4) ; un choix vide ne change rien.
    private choose(file: File | undefined): void {
        if (file === undefined) return;
        this.file.set(file);
        this.name.set(nameOf(file));
    }
}
