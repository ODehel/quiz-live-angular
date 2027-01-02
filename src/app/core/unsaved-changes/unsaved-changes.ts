import { computed, signal } from '@angular/core';

// La saisie d'un formulaire diffère-t-elle de ce qu'il contenait à l'ouverture ou au dernier enregistrement ? Revenir à la valeur de départ n'est pas un changement.
export class UnsavedChanges {
    private readonly current = computed(() => JSON.stringify(this.content()));
    private readonly saved = signal('');

    constructor(private readonly content: () => unknown) {
        this.markSaved();
    }

    exist(): boolean {
        return this.current() !== this.saved();
    }

    markSaved(): void {
        this.saved.set(this.current());
    }
}
