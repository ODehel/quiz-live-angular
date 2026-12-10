import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { cleanedName } from '../quizzes/quiz-fields';
import { nameOf } from './sound-fields';
import { Sound, SoundService } from './sound.service';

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
