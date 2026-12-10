import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { nameOf } from './sound-fields';

@Component({
    templateUrl: './sound-upload-dialog.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SoundUploadDialog {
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

    // Le nom est rempli d'après le fichier choisi, modifiable ensuite (CA-4) ; un choix vide ne change rien.
    private choose(file: File | undefined): void {
        if (file === undefined) return;
        this.file.set(file);
        this.name.set(nameOf(file));
    }
}
