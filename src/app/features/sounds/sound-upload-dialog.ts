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
        const file = (event.target as HTMLInputElement).files?.[0];
        if (file === undefined) return;
        this.file.set(file);
        this.name.set(nameOf(file));
    }
}
